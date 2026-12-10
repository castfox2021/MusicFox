# MusicFox 운영 및 복구 런북 (`deploy/RUNBOOK.md`)

## 1. 필수 환경변수 (프로덕션 `docker-compose.prod.yml`)
- **인증·서명 (필수)**:
  - `JWT_SECRET`: 32자 이상 랜덤 시크릿 (미설정 시 프로덕션 기동 차단)
  - `MEDIA_SIGNING_SECRET`: 32자 이상 랜덤 시크릿
  - `ADMIN_KEY`: 관리자 검수·정산 콘솔(`/admin`) 및 관리자 API용 시크릿
- **이메일 발송 (권장)**:
  - `RESEND_API_KEY`: Resend API 키 (또는 `MAIL_WEBHOOK_URL`)
  - `MAIL_FROM`: `MusicFox <noreply@musicfox.live>`
- **Cloudflare R2 미디어 스토리지**:
  - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`

## 2. PostgreSQL 백업 및 복구
```bash
# 일일 백업
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U "${POSTGRES_USER:-musicfox}" "${POSTGRES_DB:-musicfox}" \
  | gzip > "musicfox_backup_$(date +%Y%m%d_%H%M%S).sql.gz"

# 백업 복구 (스테이징 또는 복구 대상 DB)
gunzip -c musicfox_backup_YYYYMMDD_HHMMSS.sql.gz | \
  docker compose -f docker-compose.prod.yml exec -T postgres \
  psql -U "${POSTGRES_USER:-musicfox}" "${POSTGRES_DB:-musicfox}"
```

## 3. 고아 업로드 파일 및 만료 토큰 정리
- 만료/사용 완료된 `auth_action_tokens`, `consumed_play_sessions`는 주기적으로 정리할 수 있습니다:
  ```sql
  DELETE FROM auth_action_tokens WHERE expires_at < NOW() - INTERVAL '7 days';
  DELETE FROM consumed_play_sessions WHERE created_at < NOW() - INTERVAL '7 days';
  ```
- 로컬 디스크 모드(`media_data`) 사용 시 DB `tracks` (`audio_key`, `video_key`, `thumbnail_key`)에 없는 파일은 검수 반려 후 30일 경과 시 정리합니다.

## 4. 서버 오류 모니터링
- 백엔드 JSON 오류 로그 확인:
  ```bash
  docker compose -f docker-compose.prod.yml logs -f --tail=200 backend
  ```
- 헬스체크 엔드포인트: `GET /api/health` (`{ ok: true, database: 'postgresql' }`)
