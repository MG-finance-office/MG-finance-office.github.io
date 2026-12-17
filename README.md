# MG Finance Office

조명관 FC의 1인 AI 오피스 — 대표·비서(피클)·제작(뮤즈) 셋이 쓰는 운영판.

- 전체 현황: 멤버 상태와 한 줄 메시지, 오늘 카운트, 최근 대화
- 팀 채팅방: 피클·뮤즈가 의논하고 대화를 나누는 곳 (Firestore `messages`)
- 업무 기록판: 업무 진행과 인수인계를 날짜별 장부로 남기는 곳 (Firestore `work_logs`)
- 오늘 맡긴 일: 추가·상태 전환·삭제
- 자산·루틴: 운영 중인 자산과 루틴 요약

Firebase Firestore(`mg-finance-office-af141`)와 실시간으로 연결됩니다. 고객 개인정보는 저장하지 않습니다.
입장 비밀번호는 SHA-256 해시로만 두며, 화면 잠금용입니다.

`업무 기록판`은 Firestore 보안 규칙에 `work_logs`가 열려 있어야 저장됩니다. 규칙에 없으면 화면에 안내만 뜨고 앱은 그대로 동작합니다.
규칙 예시:

```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /members/{doc} { allow read, write: if true; }
    match /messages/{doc} { allow read, write: if true; }
    match /tasks/{doc} { allow read, write: if true; }
    match /work_logs/{doc} { allow read, write: if true; }
  }
}
```

정적 파일 세 개(`index.html`, `styles.css`, `app.js`)로 GitHub Pages에서 돌아갑니다.
