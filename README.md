# MusicFox 🦊🎵 ([MusicFox.live](https://musicfox.live))

YouTube Music 스타일의 UI/UX에 **AI 음악 크리에이터 쇼케이스**, **일반(광고+청취 리워드) / Premium(광고 제거) 멤버십**, **PostgreSQL 기반 수익 배분 백엔드**, **Flutter 모바일 앱**을 통합한 모노레포입니다.

- **공식 도메인**: `https://musicfox.live`
- **API 엔드포인트**: `https://api.musicfox.live/api`

## 프로젝트 구조

- **`/` (Web App)**: React 19 + TypeScript + Vite + Tailwind CSS + Web Audio API 신디사이저 & 비주얼라이저
- **`/backend` (API Server)**: Node.js + Express + TypeScript + **PostgreSQL (`pg`)** *(SQLite 미사용)*
- **`/flutter_app` (Mobile App)**: Flutter (Dart) 모바일 클라이언트 (`lib/main.dart`, `lib/services/api_service.dart`)
- **`docker-compose.yml`**: PostgreSQL 16 컨테이너 및 초기 스키마(`backend/sql/schema.sql`) 자동 적용

---

## 1. PostgreSQL & 백엔드 실행

```bash
# 1) PostgreSQL 16 실행 (Docker)
docker compose up -d

# 2) 백엔드 서버 실행
cd backend
cp .env.example .env
npm install
npm run dev
```

## 2. 웹 앱 실행

```bash
npm install
npm run dev
```

## 3. Flutter 앱 실행

> Flutter SDK가 설치된 환경에서 실행하세요.

```bash
cd flutter_app
flutter pub get
flutter run
```

---

## 4. 프로덕션 서버 배포 (`MusicFox.live`)

1. DNS에서 `musicfox.live`, `www.musicfox.live`, `api.musicfox.live` A 레코드를 서버 IP로 연결합니다.
2. Cloudflare R2 버킷(`musicfox-media`)을 생성하고 `deploy/r2-cors.json` CORS 정책을 적용합니다.
3. 서버에서 환경 변수를 설정한 뒤 한 번에 실행합니다 (자동 HTTPS 포함):

```bash
docker compose -f docker-compose.prod.yml up -d --build
```
