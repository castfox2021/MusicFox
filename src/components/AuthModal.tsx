import React, { useState } from 'react';
import { X, LogIn, UserPlus } from 'lucide-react';
import { apiLogin, apiRegister, type ApiUser } from '../services/api';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: ApiUser) => void;
  onOfflineDemoLogin: (displayName: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onOfflineDemoLogin,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiLogin({ email, password });
        if (res?.user) {
          onSuccess(res.user);
          onClose();
          return;
        }
      } else {
        const res = await apiRegister({
          email,
          password,
          display_name: displayName || email.split('@')[0],
        });
        if (res?.user) {
          onSuccess(res.user);
          onClose();
          return;
        }
      }
      // Fallback when backend is offline in local frontend preview
      onOfflineDemoLogin(displayName || email.split('@')[0] || 'FoxCreator');
      onClose();
    } catch {
      setError('인증에 실패했습니다. 입력 정보를 확인해 주세요.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#181818] rounded-2xl border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h3 className="text-lg font-bold text-white">
            {mode === 'login' ? 'MusicFox 로그인' : 'MusicFox 회원가입'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-[#aaaaaa] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 bg-white/[0.06] p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                mode === 'login' ? 'bg-white text-black' : 'text-[#aaaaaa]'
              }`}
            >
              로그인
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                mode === 'register' ? 'bg-white text-black' : 'text-[#aaaaaa]'
              }`}
            >
              회원가입
            </button>
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs text-[#aaaaaa] mb-1">닉네임</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="FoxCreator"
                className="w-full bg-white/[0.07] border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs text-[#aaaaaa] mb-1">이메일</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="creator@musicfox.live"
              className="w-full bg-white/[0.07] border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#aaaaaa] mb-1">비밀번호</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="6자 이상"
              className="w-full bg-white/[0.07] border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-[#ff4e45]">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-full bg-[#ff4e45] hover:bg-[#ff3b30] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            {mode === 'login' ? (
              <>
                <LogIn className="w-4 h-4" />
                <span>{loading ? '로그인 중...' : '로그인'}</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>{loading ? '가입 중...' : '가입하고 리워드 시작'}</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
