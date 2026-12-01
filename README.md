This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## 관리자 계정 설정

1. `/login/new`에서 관리자 이메일로 일반 회원가입을 합니다.
2. 프로젝트 루트에서 아래 명령으로 해당 계정에 관리자 역할을 부여합니다.

   ```bash
   npm run admin:grant -- admin@naver.com
   ```

   `.env.local`에 `MONGODB_URI`와 (선택) `MONGODB_DB`가 설정되어 있어야 합니다.
3. 해당 계정으로 다시 로그인하면 상단에 관리자페이지 메뉴가 나타납니다.

관리자 페이지 및 하위 경로는 서버에서 역할을 확인합니다. 관리자 권한은 공개 회원가입으로 지정할 수 없습니다.
관리자 메뉴에서는 신고 전체, 일반 문의·상품 문의 대화 내역, 가입 사용자와 관리자 권한을 확인할 수 있습니다. 계정 정지는 로그인과 기존 세션 접근을 차단하며, 탈퇴 처리는 계정만 비활성화하고 신고·채팅 기록은 보존합니다. 신고 접수는 로그인 후 가능하며, 새 신고는 데이터베이스에 저장됩니다.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
