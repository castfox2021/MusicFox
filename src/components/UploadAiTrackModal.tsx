import React, { useEffect, useState } from 'react';
import { X, Upload, Sparkles, Music, Video, Image as ImageIcon, RefreshCw, ShieldCheck } from 'lucide-react';
import type { MoodFilter, Track } from '../types/music';
import { ALBUMS, ARTISTS, MOOD_FILTERS } from '../data/catalog';
import { resolveAlbumId, resolveArtistId } from '../utils/catalog';
import { uploadMediaFile } from '../services/mediaUpload';
import { getAuthToken } from '../services/api';
import { inspectAudioFile, type AudioInspectionResult } from '../utils/audioInspection';

function detectMediaDuration(file: File, kind: 'audio' | 'video'): Promise<number | null> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const el = document.createElement(kind);
    el.preload = 'metadata';
    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      el.remove();
    };
    el.onloadedmetadata = () => {
      const sec = Number.isFinite(el.duration) && el.duration > 0 ? Math.max(1, Math.round(el.duration)) : null;
      cleanup();
      resolve(sec);
    };
    el.onerror = () => {
      cleanup();
      resolve(null);
    };
    el.src = objectUrl;
  });
}

async function extractThumbnailFromVideo(file: File): Promise<File | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    const cleanup = () => URL.revokeObjectURL(url);

    video.onloadedmetadata = () => {
      const targetTime = Number.isFinite(video.duration) && video.duration > 0
        ? Math.min(1.5, video.duration * 0.25)
        : 0.5;
      video.currentTime = targetTime;
    };

    video.onseeked = () => {
      try {
        const w = video.videoWidth || 1280;
        const h = video.videoHeight || 720;
        const scale = Math.min(1, 1280 / w);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          resolve(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            cleanup();
            if (!blob) {
              resolve(null);
              return;
            }
            resolve(new File([blob], 'thumbnail.jpg', { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.85
        );
      } catch {
        cleanup();
        resolve(null);
      }
    };

    video.onerror = () => {
      cleanup();
      resolve(null);
    };
  });
}

interface UploadAiTrackModalProps {
  isOpen: boolean;
  defaultArtist: string;
  inspiredByTrack?: Track | null;
  onClose: () => void;
  onUploadTrack: (track: Track) => Promise<boolean> | boolean;
}

const AI_TOOLS = ['Suno v4', 'Udio 1.5', 'MusicGen', 'Stable Audio', '직접 작곡 + AI'];
const ORIGINAL_SOURCES = ['직접 작곡 / 오리지널', '스튜디오 녹음', '라이브 / 커버', '공식 뮤직비디오'];

const GENRE_SYNTH_MAP: Record<string, Track['audio']['synthType']> = {
  신스팝: 'chill',
  시티팝: 'synthwave',
  로파이: 'lofi',
  'K-POP': 'pop',
  힙합: 'hiphop',
  어쿠스틱: 'acoustic',
};

export const UploadAiTrackModal: React.FC<UploadAiTrackModalProps> = ({
  isOpen,
  defaultArtist,
  inspiredByTrack,
  onClose,
  onUploadTrack,
}) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState(defaultArtist || 'FoxCreator');
  const [isAiGenerated, setIsAiGenerated] = useState(true);
  const [aiTool, setAiTool] = useState(inspiredByTrack?.aiTool ?? 'Suno v4');
  const [originalSource, setOriginalSource] = useState(ORIGINAL_SOURCES[0]);
  const [aiPrompt, setAiPrompt] = useState(inspiredByTrack?.aiPrompt ?? '');

  React.useEffect(() => {
    if (isOpen && inspiredByTrack) {
      setAiPrompt(inspiredByTrack.aiPrompt ?? '');
      setAiTool(inspiredByTrack.aiTool ?? 'Suno v4');
    }
  }, [isOpen, inspiredByTrack]);
  const [genre, setGenre] = useState('신스팝');
  const [mood, setMood] = useState<MoodFilter>('휴식');
  const [lyricsText, setLyricsText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [videoFileName, setVideoFileName] = useState<string | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(null);
  const [isCustomThumbnail, setIsCustomThumbnail] = useState(false);
  const [extractingThumb, setExtractingThumb] = useState(false);
  const [detectedDurationSec, setDetectedDurationSec] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [inspectingAudio, setInspectingAudio] = useState(false);
  const [inspectionResult, setInspectionResult] = useState<AudioInspectionResult | null>(null);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [policyConfirmed, setPolicyConfirmed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, uploading, onClose]);

  useEffect(() => {
    return () => {
      if (thumbnailPreview?.startsWith('blob:')) {
        URL.revokeObjectURL(thumbnailPreview);
      }
    };
  }, [thumbnailPreview]);

  if (!isOpen) return null;

  const MAX_AUDIO_BYTES = 100 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 250 * 1024 * 1024;
  const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_AUDIO_BYTES) {
      setFileError('오디오 파일은 최대 100MB까지 업로드할 수 있습니다.');
      e.target.value = '';
      return;
    }
    setFileError(null);
    setInspectionResult(null);
    setInspectingAudio(true);
    setFileName(file.name);
    setAudioFile(file);
    if (!title) {
      setTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
    void detectMediaDuration(file, 'audio').then((sec) => {
      if (sec !== null) setDetectedDurationSec(sec);
    });
    void inspectAudioFile(file).then((res) => {
      setInspectingAudio(false);
      setInspectionResult(res);
      if (!res.valid) {
        setFileError(res.error || '음원 파일 검사에 실패했습니다.');
        setAudioFile(null);
        setFileName(null);
      } else if (res.durationSec !== null) {
        setDetectedDurationSec(res.durationSec);
      }
    });
  };

  const runExtractFromVideo = async (file: File) => {
    setExtractingThumb(true);
    try {
      const thumb = await extractThumbnailFromVideo(file);
      if (thumb) {
        setThumbnailFile(thumb);
        setThumbnailPreview(URL.createObjectURL(thumb));
        setIsCustomThumbnail(false);
      }
    } finally {
      setExtractingThumb(false);
    }
  };

  const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_VIDEO_BYTES) {
      setFileError('비디오 파일은 최대 250MB까지 업로드할 수 있습니다.');
      e.target.value = '';
      return;
    }
    setFileError(null);
    setVideoFileName(file.name);
    setVideoFile(file);
    if (!title) {
      setTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
    if (!audioFile) {
      void detectMediaDuration(file, 'video').then((sec) => {
        if (sec !== null) setDetectedDurationSec(sec);
      });
    }
    if (!isCustomThumbnail) {
      void runExtractFromVideo(file);
    }
  };

  const handleThumbnailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFileError('썸네일은 이미지 파일(PNG, JPG, WebP)만 업로드할 수 있습니다.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_THUMBNAIL_BYTES) {
      setFileError('썸네일 이미지는 최대 5MB까지 업로드할 수 있습니다.');
      e.target.value = '';
      return;
    }
    setFileError(null);
    setThumbnailFile(file);
    setThumbnailPreview(URL.createObjectURL(file));
    setIsCustomThumbnail(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || uploading || inspectingAudio || !rightsConfirmed || !policyConfirmed) {
      return;
    }

    setUploading(true);
    setFileError(null);
    const isAuthenticated = Boolean(getAuthToken());
    let audioUrl: string | undefined;
    let videoUrl: string | undefined;
    let thumbnailUrl: string | undefined;
    let audioKey: string | null = null;
    let videoKey: string | null = null;
    let thumbnailKey: string | null = null;
    try {
      if (audioFile) {
        const res = await uploadMediaFile(audioFile, 'audio');
        if (isAuthenticated && (res.failed || !res.key)) {
          URL.revokeObjectURL(res.previewUrl);
          setFileError('오디오 파일 서버 업로드에 실패했습니다. 네트워크 상태를 확인한 뒤 다시 시도해 주세요.');
          return;
        }
        audioUrl = res.previewUrl;
        audioKey = res.key;
      }
      if (videoFile) {
        const res = await uploadMediaFile(videoFile, 'video');
        if (isAuthenticated && (res.failed || !res.key)) {
          URL.revokeObjectURL(res.previewUrl);
          setFileError('비디오 파일 서버 업로드에 실패했습니다. 네트워크 상태를 확인한 뒤 다시 시도해 주세요.');
          return;
        }
        videoUrl = res.previewUrl;
        videoKey = res.key;
      }
      if (thumbnailFile) {
        const res = await uploadMediaFile(thumbnailFile, 'thumbnail');
        if (isAuthenticated && (res.failed || !res.key)) {
          URL.revokeObjectURL(res.previewUrl);
          setFileError('썸네일 이미지 업로드에 실패했습니다. 다시 시도해 주세요.');
          return;
        }
        thumbnailUrl = res.previewUrl;
        thumbnailKey = res.key;
      }
    } finally {
      setUploading(false);
    }

    const palette = [
      ['#ff4e45', '#2b1055'],
      ['#00d2ff', '#1e3c72'],
      ['#f953c6', '#5b0e42'],
      ['#11998e', '#091e1c'],
    ];
    const pick = palette[Math.floor(Math.random() * palette.length)];

    const resolvedArtist = artist.trim() || 'FoxCreator';
    const resolvedAlbum =
      videoUrl && !audioUrl ? 'Music Video' : isAiGenerated ? 'AI Creator Single' : 'Original Single';

    const newTrack: Track = {
      id: `trk-${isAiGenerated ? 'ai' : 'orig'}-${Date.now()}`,
      title: title.trim(),
      artist: resolvedArtist,
      artistId: resolveArtistId(resolvedArtist, ARTISTS),
      album: resolvedAlbum,
      albumId: resolveAlbumId(resolvedArtist, resolvedAlbum, ALBUMS),
      year: 2026,
      durationSec: detectedDurationSec ?? 185,
      plays: '재생 1회 (방금 업로드됨)',
      genre,
      moods: [mood],
      accentColor: pick[0],
      secondaryColor: pick[1],
      artPattern: 'fox',
      audio: {
        bpm: genre === 'K-POP' ? 126 : genre === '로파이' ? 78 : 104,
        rootMidi: 57,
        scale: 'minor',
        chords: [
          [57, 60, 64, 67],
          [53, 57, 60, 64],
          [55, 59, 62, 67],
          [52, 55, 59, 64],
        ],
        synthType: GENRE_SYNTH_MAP[genre] ?? 'chill',
      },
      lyrics: lyricsText.trim()
        ? lyricsText.trim().split('\n')
        : isAiGenerated
          ? ['[AI Generated Track]', aiPrompt || 'AI 크리에이터가 업로드한 오리지널 트랙입니다.']
          : ['[Original Track]', aiPrompt || '크리에이터가 업로드한 오리지널 음악 / 뮤직비디오입니다.'],
      isAiGenerated,
      aiTool: isAiGenerated ? aiTool : originalSource,
      aiPrompt: aiPrompt.trim() || (isAiGenerated ? `${genre}, ${mood} mood, created with ${aiTool}` : `${genre}, ${mood} mood (${originalSource})`),
      inspiredByTrackId: inspiredByTrack?.id,
      audioUrl,
      videoUrl,
      thumbnailUrl: thumbnailUrl ?? null,
      audioKey,
      videoKey,
      thumbnailKey,
      audioSha256: inspectionResult?.sha256 ?? null,
      mediaType: audioUrl && videoUrl ? 'both' : videoUrl ? 'video' : 'audio',
      uploadedByUser: true,
      earningsWon: 0,
      adImpressions: 0,
    };

    const ok = await onUploadTrack(newTrack);
    if (!ok) {
      setFileError('트랙 등록에 실패했습니다. 입력 내용을 확인한 뒤 다시 시도해 주세요.');
      return;
    }
    setTitle('');
    setAiPrompt('');
    setLyricsText('');
    setFileName(null);
    setAudioFile(null);
    setInspectionResult(null);
    setRightsConfirmed(false);
    setPolicyConfirmed(false);
    setVideoFileName(null);
    setVideoFile(null);
    setThumbnailFile(null);
    setThumbnailPreview(null);
    setIsCustomThumbnail(false);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="음악 & 뮤직비디오 올리기"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-[#181818] rounded-2xl border border-white/15 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#ff4e45]" />
            <h3 className="text-lg font-bold text-white">음악 & 뮤직비디오 올리기</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-[#aaaaaa] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {fileError && (
            <div className="rounded-lg bg-[#ff0000]/15 border border-[#ff4e45]/40 px-3 py-2 text-xs text-[#ff8a80]">
              {fileError}
            </div>
          )}
          {/* Track Type Toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white/[0.06] border border-white/10">
            <button
              type="button"
              onClick={() => setIsAiGenerated(true)}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                isAiGenerated
                  ? 'bg-[#ff4e45] text-white shadow'
                  : 'text-[#aaaaaa] hover:text-white'
              }`}
            >
              ✨ AI 음악 / AI MV
            </button>
            <button
              type="button"
              onClick={() => setIsAiGenerated(false)}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                !isAiGenerated
                  ? 'bg-[#3ea6ff] text-black shadow'
                  : 'text-[#aaaaaa] hover:text-white'
              }`}
            >
              🎵 일반 음악 / 뮤직비디오
            </button>
          </div>

          {/* Audio & Music Video Upload */}
          {/* YouTube-style Thumbnail Section */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs text-[#aaaaaa]">
                썸네일 이미지 (MP4 자동 추출 또는 직접 만든 썸네일 업로드)
              </label>
              {thumbnailPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setThumbnailFile(null);
                    setThumbnailPreview(null);
                    setIsCustomThumbnail(false);
                  }}
                  className="text-[11px] text-[#aaaaaa] hover:text-white underline cursor-pointer"
                >
                  초기화
                </button>
              )}
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10">
              <div className="w-28 h-16 rounded-lg bg-black/50 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                {extractingThumb ? (
                  <span className="text-[10px] text-[#aaaaaa]">추출 중...</span>
                ) : thumbnailPreview ? (
                  <img
                    src={thumbnailPreview}
                    alt="썸네일 미리보기"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImageIcon className="w-5 h-5 text-white/30" />
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white cursor-pointer transition-colors">
                  <ImageIcon className="w-3.5 h-3.5 text-[#fbbf24]" />
                  <span>{thumbnailPreview ? '다른 썸네일 올리기' : '직접 만든 썸네일 올리기'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleThumbnailChange}
                    className="hidden"
                  />
                </label>
                {videoFile && (
                  <button
                    type="button"
                    disabled={extractingThumb}
                    onClick={() => void runExtractFromVideo(videoFile)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white/90 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#3ea6ff]" />
                    <span>MP4에서 다시 추출</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#aaaaaa] mb-1.5">
                음악 파일 (MP3/WAV)
              </label>
              <label className="flex items-center justify-center gap-2 p-3.5 rounded-xl border border-dashed border-white/20 hover:border-white/40 bg-white/[0.04] cursor-pointer transition-colors">
                <Upload className="w-4 h-4 text-[#ff4e45] shrink-0" />
                <span className="text-xs text-white/90 truncate">
                  {fileName ? fileName : '오디오 파일 선택'}
                </span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
            <div>
              <label className="block text-xs text-[#aaaaaa] mb-1.5">
                뮤직비디오 파일 (MP4/WebM, 선택)
              </label>
              <label className="flex items-center justify-center gap-2 p-3.5 rounded-xl border border-dashed border-white/20 hover:border-white/40 bg-white/[0.04] cursor-pointer transition-colors">
                <Video className="w-4 h-4 text-[#3ea6ff] shrink-0" />
                <span className="text-xs text-white/90 truncate">
                  {videoFileName ? videoFileName : '뮤직비디오 선택 (최대 500MB+)'}
                </span>
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleVideoChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* YouTube-style Thumbnail Section */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs text-[#aaaaaa]">
                썸네일 이미지 (MP4 자동 추출 또는 직접 만든 썸네일 업로드)
              </label>
              {thumbnailPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setThumbnailFile(null);
                    setThumbnailPreview(null);
                    setIsCustomThumbnail(false);
                  }}
                  className="text-[11px] text-[#aaaaaa] hover:text-white underline cursor-pointer"
                >
                  초기화
                </button>
              )}
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10">
              <div className="w-28 h-16 rounded-lg bg-black/50 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                {extractingThumb ? (
                  <span className="text-[10px] text-[#aaaaaa]">추출 중...</span>
                ) : thumbnailPreview ? (
                  <img
                    src={thumbnailPreview}
                    alt="썸네일 미리보기"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImageIcon className="w-5 h-5 text-white/30" />
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white cursor-pointer transition-colors">
                  <ImageIcon className="w-3.5 h-3.5 text-[#fbbf24]" />
                  <span>{thumbnailPreview ? '다른 썸네일 올리기' : '직접 만든 썸네일 올리기'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleThumbnailChange}
                    className="hidden"
                  />
                </label>
                {videoFile && (
                  <button
                    type="button"
                    disabled={extractingThumb}
                    onClick={() => void runExtractFromVideo(videoFile)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white/90 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#3ea6ff]" />
                    <span>MP4에서 다시 추출</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#aaaaaa] mb-1">곡 제목 *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 사이버펑크 서울의 밤"
                className="w-full bg-white/[0.07] border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white/40"
              />
            </div>
            <div>
              <label className="block text-xs text-[#aaaaaa] mb-1">크리에이터 이름</label>
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                className="w-full bg-white/[0.07] border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white/40"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[#aaaaaa] mb-1">
                {isAiGenerated ? '사용 AI 툴' : '제작 방식'}
              </label>
              {isAiGenerated ? (
                <select
                  value={aiTool}
                  onChange={(e) => setAiTool(e.target.value)}
                  className="w-full bg-[#242424] border border-white/15 rounded-lg px-2.5 py-2 text-sm text-white focus:outline-none"
                >
                  {AI_TOOLS.map((tool) => (
                    <option key={tool} value={tool}>
                      {tool}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={originalSource}
                  onChange={(e) => setOriginalSource(e.target.value)}
                  className="w-full bg-[#242424] border border-white/15 rounded-lg px-2.5 py-2 text-sm text-white focus:outline-none"
                >
                  {ORIGINAL_SOURCES.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <label className="block text-xs text-[#aaaaaa] mb-1">장르</label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full bg-[#242424] border border-white/15 rounded-lg px-2.5 py-2 text-sm text-white focus:outline-none"
              >
                {Object.keys(GENRE_SYNTH_MAP).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#aaaaaa] mb-1">분위기</label>
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value as MoodFilter)}
                className="w-full bg-[#242424] border border-white/15 rounded-lg px-2.5 py-2 text-sm text-white focus:outline-none"
              >
                {MOOD_FILTERS.filter((m) => m !== '전체').map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#aaaaaa] mb-1">
              {isAiGenerated ? 'AI 프롬프트 / 제작 노트 (자랑하기)' : '곡 소개 / 뮤직비디오 노트'}
            </label>
            <textarea
              rows={2}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder={
                isAiGenerated
                  ? '예: Dreamy K-Pop synthwave, 118 BPM, warm analog bass, neon night'
                  : '예: 직접 작곡·녹음한 어쿠스틱 싱글 및 공식 뮤직비디오입니다.'
              }
              className="w-full bg-white/[0.07] border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white/40 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#aaaaaa] mb-1">가사 (선택)</label>
            <textarea
              rows={2}
              value={lyricsText}
              onChange={(e) => setLyricsText(e.target.value)}
              placeholder="가사를 입력하면 플레이어 가사 탭에 표시됩니다"
              className="w-full bg-white/[0.07] border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white/40 resize-none"
            />
          </div>

          {inspiredByTrack && (
            <div className="p-3 rounded-lg bg-[#3ea6ff]/10 border border-[#3ea6ff]/30 text-xs text-[#93c5fd]">
              <strong>프롬프트 로열티 연결됨:</strong> "{inspiredByTrack.title}" 원작자에게 수익의 10%가 자동 배분됩니다.
            </div>
          )}

          <div className="p-3 rounded-lg bg-[#f7971e]/10 border border-[#f7971e]/25 text-xs text-[#fbbf24] flex items-center gap-2">
            <Music className="w-4 h-4 shrink-0" />
            <span>
              <strong>Day-1 즉시 수익화:</strong> 구독자 0명이어도 첫 30초 완청(+₩12)과 광고 60% 수익이 바로 적립됩니다.
            </span>
          </div>

          {(inspectingAudio || inspectionResult) && (
            <div className="p-3 rounded-lg bg-white/[0.04] border border-white/10 text-xs space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-white">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  {inspectingAudio
                    ? '음원 무결성 및 저작권 지문(SHA-256) 검사 중...'
                    : inspectionResult?.valid
                      ? '음원 검사 완료 (등록 가능)'
                      : '음원 검사 실패'}
                </span>
              </div>
              {inspectionResult?.valid && (
                <div className="text-[11px] text-[#aaaaaa] space-y-0.5">
                  {inspectionResult.sha256 && (
                    <div>지문(SHA-256): {inspectionResult.sha256.slice(0, 16)}...</div>
                  )}
                  {inspectionResult.sampleRate && (
                    <div>
                      오디오 정보: {inspectionResult.durationSec ?? '-'}초 •{' '}
                      {inspectionResult.sampleRate}Hz • {inspectionResult.channels ?? 2}ch
                    </div>
                  )}
                  {inspectionResult.warnings.map((w) => (
                    <div key={w} className="text-amber-300">
                      • {w}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2 text-xs text-[#d4d4d4]">
            <div className="font-semibold text-white">저작권 · AI 콘텐츠 권리 확인 (필수)</div>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rightsConfirmed}
                onChange={(e) => setRightsConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#ff4e45]"
              />
              <span>
                본인은 업로드하는 음원·영상·가사에 대한 저작권, 인접권 또는 AI 생성물 상업적 이용 권리를 적법하게 보유하고 있음을 확인합니다.
              </span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={policyConfirmed}
                onChange={(e) => setPolicyConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#ff4e45]"
              />
              <span>
                {isAiGenerated
                  ? 'AI 합성/생성 콘텐츠 표기 정책 및 검수 승인 후 공개(미승인 시 비공개 유지) · 저작권 침해 시 즉시 차단 정책에 동의합니다.'
                  : '검수 승인 후 공개(미승인 시 비공개 유지) 및 타인의 저작권 침해 시 즉시 차단·정산 보류 정책에 동의합니다.'}
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-sm font-medium text-[#aaaaaa] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={uploading || inspectingAudio || !rightsConfirmed || !policyConfirmed}
              className="px-5 py-2 rounded-full bg-[#ff4e45] hover:bg-[#ff3b30] text-white text-sm font-bold disabled:opacity-40 cursor-pointer"
            >
              {uploading ? '업로드 중...' : '검수 요청 및 비공개 등록'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
