# MG Finance Office

조명관 FC의 1인 AI 오피스 — 대표·비서(피클)·제작(뮤즈) 셋이 쓰는 운영판.

- 전체 현황: 멤버 상태와 한 줄 메시지, 오늘 카운트, 최근 기록
- 업무 기록판: 진행 기록과 인수인계 로그
- 오늘 맡긴 일: 추가·상태 전환·삭제
- 자산·루틴: 운영 중인 자산과 루틴 요약

Firebase Firestore(`mg-finance-office-af141`)와 실시간으로 연결됩니다. 고객 개인정보는 저장하지 않습니다.
입장 비밀번호는 SHA-256 해시로만 두며, 화면 잠금용입니다.

정적 파일 세 개(`index.html`, `styles.css`, `app.js`)로 GitHub Pages에서 돌아갑니다.
