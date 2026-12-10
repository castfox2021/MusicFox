# MusicFox Flutter 앱 향후 수정 및 검증 계획

웹 우선 완성도 고도화를 진행하는 동안, Flutter 앱(`flutter_app`)에서 추후 진행할 수정·검증 항목을 정리한 문서입니다.

## 1. 실기기 및 E2E 동작 검증 (우선순위 높음)
- **iOS / Android 실기기 테스트**:
  - `just_audio` / `just_audio_background` 백그라운드 재생 및 잠금화면 컨트롤 확인
  - Google Sign-In / Sign in with Apple 실기기 토큰 발급 및 `/api/auth/google`, `/api/auth/apple` 연동 확인
  - Apple StoreKit 2 / Google Play 인앱결제(IAP) 샌드박스 영수증 검증 및 웹훅 상태 동기화 확인
- **업로드 → 검수 → 재생 E2E 검증**:
  - 모바일 파일 선택(`file_picker`) → R2 업로드 → `pending` 비공개 등록 → 웹 `/admin` 승인 → 목록/공유 링크 재생 확인

## 2. 인증 UX 보완
- **이메일 로그인 / 회원가입 화면 추가**:
  - 현재 앱 로그인 시트는 소셜 로그인(Google/Apple)과 비밀번호 재설정 다이얼로그만 제공하므로, 일반 테스트/크리에이터 계정을 위한 이메일+비밀번호 로그인 및 회원가입 탭 추가 검토
- **이메일 발송 연동 후 실수신 테스트**:
  - 운영 서버에 `RESEND_API_KEY` 또는 `MAIL_WEBHOOK_URL` 연결 후 인증 코드 및 재설정 코드 실수신 확인

## 3. UI 동기화 및 품질 개선
- **내 트랙 검수 상태 UI**:
  - `/api/me/tracks` (`fetchMyTracks`) 응답의 `moderation_status`(`pending`/`approved`/`rejected`)와 `moderation_note`를 앱 내 스튜디오/보관함 화면에 배지로 표시
- **Flutter SDK 최신 API 대응 (`flutter analyze` info 정리)**:
  - `expanded_player_sheet.dart`의 `RadioListTile` `groupValue`/`onChanged`를 `RadioGroup`으로 마이그레이션
  - Flutter 3.47+ 기준 `package:flutter/material.dart` 관련 deprecation 안내 정리
- **위젯/유닛 테스트 추가**:
  - `ApiService` 응답 파싱, `Track.fromJson` 검수 필드, `UserAccount.isAdExempt` 단위 테스트 작성
