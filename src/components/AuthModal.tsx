import React, { useState } from 'react';
import { X, LogIn, UserPlus } from 'lucide-react';
import {
  apiAppleLogin,
  apiGoogleLogin,
  apiLogin,
  apiRegister,
  type ApiUser,
} from '../services/api';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: ApiUser) => void;
  onOfflineDemoLogin: (displayName: string) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
          }) => void;
          prompt: () => void;
        };
      };
    };
    AppleID?: {
      auth?: {
        init: (cfg: {
          clientId: string;
          scope: string;
          redirectURI: string;
          usePopup: boolean;
        }) => void;
        signIn: () => Promise<{
          authorization?: { id_token?: string };
          user?: { name?: { firstName?: string; lastName?: string } };
        }>;
      };
    };
  }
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

  const handleGoogleLogin = () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (clientId && window.google?.accounts?.id) {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (res) => {
          if (!res.credential) return;
          void apiGoogleLogin(res.credential).then((auth) => {
            if (auth?.user) {
              onSuccess(auth.user);
              onClose();
            }
          });
        },
      });
      window.google.accounts.id.prompt();
      return;
    }
    onOfflineDemoLogin('Google User');
    onClose();
  };

  const handleAppleLogin = async () => {
    const clientId = import.meta.env.VITE_APPLE_CLIENT_ID;
    if (clientId && window.AppleID?.auth) {
      try {
        window.AppleID.auth.init({
          clientId,
          scope: 'name email',
          redirectURI: window.location.origin,
          usePopup: true,
        });
        const res = await window.AppleID.auth.signIn();
        const idToken = res.authorization?.id_token;
        if (idToken) {
          const fullName = [res.user?.name?.firstName, res.user?.name?.lastName]
            .filter(Boolean)
            .join(' ');
          const auth = await apiAppleLogin(idToken, fullName || undefined);
          if (auth?.user) {
            onSuccess(auth.user);
            onClose();
            return;
          }
        }
      } catch {
        setError('Apple 로그인에 실패했습니다.');
        return;
      }
    }
    onOfflineDemoLogin('Apple User');
    onClose();
  };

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

        <div className="p-6 space-y-4">
          {/* Social Sign-In Buttons */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-white/90 text-black text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.03v3.14C3.05 21.18 7.21 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.03 14.03A7.18 7.18 0 0 1 4.65 12c0-.7.13-1.38.38-2.03V6.83H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.17l4-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.83c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.82 1.03 6.83l4 3.14c.98-2.95 3.73-5.14 6.97-5.14Z"
                />
              </svg>
              <span>Google로 계속하기</span>
            </button>

            <button
              type="button"
              onClick={() => void handleAppleLogin()}
              className="w-full py-2.5 px-4 rounded-full bg-black hover:bg-neutral-900 text-white border border-white/25 text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white">
                <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
              </svg>
              <span>Apple로 계속하기</span>
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#aaaaaa]">
            <div className="flex-1 border-t border-white/10" />
            <span>또는 이메일로 계속</span>
            <div className="flex-1 border-t border-white/10" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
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
                  <span>{loading ? '로그인 중...' : '이메일로 로그인'}</span>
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
    </div>
  );
};
