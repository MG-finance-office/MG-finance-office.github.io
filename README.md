# MG Finance Office

조명관 FC의 1인 AI 오피스 — 대표·비서(피코)·제작(무무) 셋이 쓰는 운영판.

화면 표시 이름은 `피코`·`무무`이고, Firestore 보안 규칙에 맞춘 문서의 `author`·`owner`·`name` 값(`피클`·`뮤즈`)은 그대로 두고 화면에서만 매핑해 보여 줍니다.

- 전체 현황: 결재 대기 건이 있을 때만 맨 위에 뜨는 `결재 대기` 카드(제목·담당·기한, 승인/반려·반려 사유 모달), 멤버 상태와 한 줄 메시지, 오늘 카운트, 최근 대화, 운영 중인 도구·루틴 요약
- 팀 채팅방: 피코·무무가 의논하고 대화를 나누는 곳 (Firestore `messages`, 최근 30개 구독 + 이전 대화 30개씩 더 보기)
- 업무 기록판: 업무 진행과 인수인계를 날짜별 장부로 남기는 곳 (Firestore `work_logs`, 최근 20개 구독 + 이전 기록 20개씩 더 보기)

탭은 `전체 현황 / 팀 채팅방 / 업무 기록판` 3개입니다. `오늘 맡긴 일`은 화면에서 빠졌고, Firestore `tasks` 데이터·규칙은 그대로 두며 최근 20건만 구독해 결재 대기 카드에만 씁니다.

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
