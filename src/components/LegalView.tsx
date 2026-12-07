import React from 'react';
import { ArrowLeft, ShieldCheck, FileText } from 'lucide-react';

interface LegalViewProps {
  kind: 'privacy' | 'terms';
  onBack: () => void;
}

export const LegalView: React.FC<LegalViewProps> = ({ kind, onBack }) => {
  const isPrivacy = kind === 'privacy';

  return (
    <div className="px-6 md:px-10 py-8 max-w-3xl mx-auto space-y-6 pb-16">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm text-[#aaaaaa] hover:text-white cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>돌아가기</span>
      </button>

      <div className="flex items-center gap-2.5">
        {isPrivacy ? (
          <ShieldCheck className="w-6 h-6 text-[#ff4e45]" />
        ) : (
          <FileText className="w-6 h-6 text-[#ff4e45]" />
        )}
        <h1 className="text-2xl font-black text-white">
          {isPrivacy ? 'MusicFox 개인정보처리방침' : 'MusicFox 서비스 이용약관'}
        </h1>
      </div>

      <div className="p-6 rounded-2xl bg-[#141414] border border-white/10 space-y-4 text-sm text-[#d4d4d4] leading-relaxed">
        {isPrivacy ? (
          <>
            <p>
              <strong>1. 수집하는 개인정보 항목</strong>
              <br />
              MusicFox(musicfox.live)는 회원가입, 소셜 로그인(Google/Apple), 크리에이터 수익 정산 및 청취 리워드(FP) 제공을 위해 이메일, 닉네임, 인증 식별자(sub)를 수집합니다.
            </p>
            <p>
              <strong>2. 개인정보의 이용 목적</strong>
              <br />
              AI 음악 업로드 관리, 광고 수익 20% 청취자 배분 및 크리에이터 Day-1 수익 정산, 부정 이용 방지(Anti-Fraud), 고객 문의 응대에 사용됩니다.
            </p>
            <p>
              <strong>3. 계정 탈퇴 및 개인정보 파기</strong>
              <br />
              이용자는 언제든지 웹 또는 앱 내 <strong>멤버십 및 계정 설정 → 계정 삭제(탈퇴)</strong>를 통해 즉시 계정을 삭제할 수 있으며, 삭제 시 회원 데이터는 지체 없이 파기됩니다.
            </p>
            <p>
              <strong>4. 문의처</strong>
              <br />
              개인정보 보호 책임자 이메일: sironge@naver.com
            </p>
          </>
        ) : (
          <>
            <p>
              <strong>1. 서비스 목적</strong>
              <br />
              MusicFox는 AI 음악 크리에이터가 자신의 음원과 뮤직비디오를 공유하고, 구독자 수 제한 없이 Day-1 즉시 수익화(광고·구독 풀·프롬프트 로열티)를 경험할 수 있는 음악 스트리밍 플랫폼입니다.
            </p>
            <p>
              <strong>2. 저작권 및 콘텐츠 정책</strong>
              <br />
              크리에이터는 타인의 저작권을 침해하지 않는 적법한 AI 생성 또는 오리지널 음원만 업로드해야 합니다. 불법·유해 콘텐츠나 저작권 침해 신고가 접수될 경우 운영정책에 따라 즉시 차단·삭제될 수 있습니다.
            </p>
            <p>
              <strong>3. 멤버십 및 수익 배분</strong>
              <br />
              무료 회원은 광고가 노출되며 로그인 시 광고 수익의 20%가 Fox Point(FP)로 적립됩니다. MusicFox Premium 회원은 광고 없이 서비스를 이용할 수 있습니다.
            </p>
          </>
        )}
      </div>
    </div>
  );
};
