import { MongoClient } from "mongodb";

async function grantAdmin() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("사용법: npm run admin:grant -- <가입한 이메일>");
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI를 환경 변수 또는 .env.local에 설정해 주세요.");
  }

  const client = new MongoClient(uri);
  try {
    await client.connect();
    const database = process.env.MONGODB_DB
      ? client.db(process.env.MONGODB_DB)
      : client.db();
    const result = await database
      .collection("users")
      .updateOne({ email }, { $set: { role: "admin" } });

    if (result.matchedCount === 0) {
      throw new Error("해당 이메일의 가입 계정이 없습니다. 먼저 회원가입해 주세요.");
    }

    console.log(`관리자 권한을 부여했습니다: ${email}`);
  } finally {
    await client.close();
  }
}

grantAdmin().catch((error) => {
  console.error(error instanceof Error ? error.message : "관리자 권한 부여 실패");
  process.exitCode = 1;
});
