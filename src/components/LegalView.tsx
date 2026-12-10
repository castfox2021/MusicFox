import React from 'react';
import { ArrowLeft, ShieldCheck, FileText, Copyright } from 'lucide-react';

export type LegalKind = 'privacy' | 'terms' | 'copyright';

interface LegalViewProps {
  kind: LegalKind;
  onBack: () => void;
  onSwitchKind?: (kind: LegalKind) => void;
}

export const LegalView: React.FC<LegalViewProps> = ({
  kind,
  onBack,
  onSwitchKind,
}) => {
  const title =
    kind === 'privacy'
      ? 'MusicFox 개인정보처리방침'
      : kind === 'copyright'
        ? 'MusicFox 저작권 및 권리침해 처리 정책'
        : 'MusicFox 서비스 이용약관';

  const Icon =
    kind === 'privacy' ? ShieldCheck : kind === 'copyright' ? Copyright : FileText;

  return (
    <div className="px-6 md:px-10 py-8 max-w-4xl mx-auto space-y-6 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm text-[#aaaaaa] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>돌아가기</span>
        </button>

        {onSwitchKind && (
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'terms', label: '이용약관' },
                { id: 'privacy', label: '개인정보처리방침' },
                { id: 'copyright', label: '저작권 정책' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSwitchKind(tab.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                  kind === tab.id
                    ? 'bg-white text-black'
                    : 'bg-white/10 text-[#cccccc] hover:bg-white/15'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        <Icon className="w-6 h-6 text-[#ff4e45]" />
        <div>
          <h1 className="text-2xl font-black text-white">{title}</h1>
          <p className="text-xs text-[#aaaaaa] mt-0.5">시행일: 2026년 12월 1일 • MusicFox.live</p>
        </div>
      </div>

      <div className="p-6 rounded-2xl bg-[#141414] border border-white/10 space-y-5 text-sm text-[#d4d4d4] leading-relaxed">
        {kind === 'privacy' && (
          <>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">1. 수집하는 개인정보 항목 및 수집 방법</h2>
              <p>
                MusicFox(musicfox.live)는 서비스 제공을 위해 최소한의 개인정보를 수집합니다.
                이메일 가입 시 이메일 주소·닉네임·암호화된 비밀번호를, 소셜 로그인(Google/Apple) 시
                이메일·표시 이름·프로필 이미지·인증 식별자(sub)를 수집합니다. 크리에이터 출금 정산 신청 시
                은행명·계좌번호·예금주 성명을 추가로 수집할 수 있습니다.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">2. 개인정보의 이용 목적</h2>
              <p>
                수집된 정보는 ① 회원 식별 및 계정 보안(이메일 인증·비밀번호 재설정), ② AI·오리지널 음원 업로드 검수 및
                저작권 권리 확인, ③ 청취 리워드(FP) 및 크리에이터 수익 배분·정산, ④ 부정 재생·어뷰징(Anti-Fraud) 탐지,
                ⑤ 유료 멤버십(Premium) 결제·구독 상태 동기화에 이용됩니다.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">3. 개인정보의 처리 위탁 및 제3자 제공</h2>
              <p>
                MusicFox는 이용자의 동의 없이 개인정보를 외부에 판매하지 않습니다. 다만 결제 검증(Apple App Store,
                Google Play), 소셜 인증(Google, Apple), 클라우드 미디어 저장·전송(Cloudflare R2) 등 서비스 운영에
                필수적인 인프라 제공사에 한해 안전하게 처리 위탁될 수 있습니다.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">4. 로컬 스토리지 및 쿠키 사용</h2>
              <p>
                웹 앱은 로그인 세션 토큰(JWT), 볼륨·반복·셔플 등 플레이어 환경설정, 그리고 관리자 콘솔 임시 세션 키를
                브라우저 저장소(`localStorage` / `sessionStorage`)에 보관합니다. 이용자는 브라우저 설정에서 언제든
                이를 삭제할 수 있습니다.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">5. 보유 기간, 계정 탈퇴 및 문의처</h2>
              <p>
                이용자는 언제든지 웹 또는 앱의 <strong>계정 설정 → 계정 삭제(탈퇴)</strong>를 통해 즉시 계정을 삭제할 수 있으며,
                법령상 보존 의무가 있는 정산·결제 기록을 제외한 회원 데이터는 지체 없이 파기됩니다.
                <br />
                개인정보 보호 책임자 문의: <span className="text-white">sironge@naver.com</span>
              </p>
            </section>
          </>
        )}

        {kind === 'terms' && (
          <>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">1. 서비스 목적 및 이용 자격</h2>
              <p>
                MusicFox는 크리에이터가 적법하게 제작한 AI 음악 및 오리지널 음원·뮤직비디오를 공유하고,
                구독자 수 제한 없이 첫 재생부터 광고·구독 풀·프롬프트 로열티 수익을 나눌 수 있는 스트리밍 플랫폼입니다.
                만 14세 미만 아동은 법정대리인의 동의 없이 유료 결제 및 크리에이터 정산 기능을 이용할 수 없습니다.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">2. 크리에이터 콘텐츠 및 라이선스 부여</h2>
              <p>
                업로드한 콘텐츠의 저작권은 원칙적으로 크리에이터(또는 원저작권자)에게 귀속됩니다. 다만 크리에이터는
                MusicFox 서비스 내 스트리밍·미리듣기·검색·추천·홍보에 필요한 범위에서 비독점적·무상·전 세계적 이용 라이선스를
                MusicFox에 부여하며, 업로드 전 본인이 상업적 이용 권리를 보유하고 있음을 보증해야 합니다.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">3. 사전 음원 검사 및 AI 콘텐츠 표기 의무</h2>
              <p>
                모든 신규 업로드 트랙은 업로드 시 자동 음원 무결성·해시(SHA-256) 검사를 거치며,{' '}
                <strong>비공개(`pending`) 상태</strong>로 등록된 후 운영자·검수자의 승인을 거쳐 공개됩니다.
                AI 도구로 생성·합성된 음악은 반드시 AI 생성 여부 및 사용 도구를 사실대로 표기해야 합니다.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">4. 금지 행위 및 반복 위반 제재</h2>
              <p>
                타인의 저작물 무단 업로드, 자동화 봇을 이용한 허위 재생·광고 어뷰징, 타인 사칭, 혐오·불법 콘텐츠 유포는
                엄격히 금지됩니다. 위반 시 해당 트랙은 즉시 비공개·차단되며 미지급 정산액이 보류될 수 있고,
                반복 위반 계정은 영구 해지됩니다.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">5. 멤버십(Premium) 및 수익 정산</h2>
              <p>
                무료 회원은 광고 시청을 통해 Fox Point(FP)를 적립할 수 있으며, Premium 회원은 광고 없이 스트리밍을 이용할 수 있습니다.
                구독 결제·해지·환불은 Apple App Store / Google Play 또는 웹 결제 정책에 따릅니다.
              </p>
            </section>
          </>
        )}

        {kind === 'copyright' && (
          <>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">1. 자동 음원 지문(Content-ID 스타일) 및 중복 검사</h2>
              <p>
                MusicFox는 업로드 단계에서 음원 파일의 SHA-256 디지털 지문과 오디오 디코딩 무결성을 검사합니다.
                기존에 저작권 또는 운영정책 위반으로 차단(`blocked`/`rejected`)된 음원 지문과 일치하는 파일은 업로드가
                즉시 거부되며, 기존 트랙과 동일한 해시가 감지될 경우 자동으로 <strong>저작권 확인 필요</strong> 상태로 분류되어
                검수자 확인 전까지 공개되지 않습니다.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">2. 저작권 침해 신고 (DMCA / 저작권법 준수)</h2>
              <p>
                자신의 저작물이 무단으로 업로드·공유되었다고 판단되는 권리자는 앱/웹 플레이어의{' '}
                <strong>트랙 신고하기(저작권 침해 / 무단 도용 의심)</strong> 또는 권리 침해 신고 메일(
                <span className="text-white">sironge@naver.com</span>)로 ① 침해 주장 저작물 정보, ② 대상 트랙 URL/ID,
                ③ 권리자 증빙 자료를 제출할 수 있습니다.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">3. 게시 중단 및 이의 제기(반론 통지)</h2>
              <p>
                정당한 권리 침해 신고가 접수되면 검수팀이 해당 트랙을 즉시 비공개 전환하고 업로더에게 사유를 통지합니다.
                착오나 정당한 라이선스 보유로 인해 비공개 처리된 경우, 업로더는 라이선스 증빙을 첨부해 반론 통지를 제출해
                재검수를 요청할 수 있습니다.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-white">4. 반복 저작권 침해자(삼진아웃) 정책</h2>
              <p>
                유효한 저작권 침해 경고가 누적 3회 이상 확정된 계정은 크리에이터 업로드 및 수익 정산 권한이 영구 제한되며
                계정이 해지될 수 있습니다.
              </p>
            </section>
          </>
        )}
      </div>
    </div>
  );
};
