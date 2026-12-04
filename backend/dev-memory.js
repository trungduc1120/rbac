// Chạy thử không cần cài MongoDB: dùng MongoDB trong bộ nhớ (devDependency mongodb-memory-server).
// Dữ liệu mất khi tắt server. Dùng:  npm run dev:memory
process.env.JWT_SECRET = process.env.JWT_SECRET || "dev-secret-only";
process.env.CORS_ORIGINS = process.env.CORS_ORIGINS || "http://127.0.0.1:5500,http://localhost:5500";
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { createApp } = require("./server");
const { seed } = require("./seed");

(async () => {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri("it4409_rbac"));
  await seed();
  const PORT = Number(process.env.PORT || 3001);
  createApp().listen(PORT, () => console.log(`Server (in-memory DB) running on http://localhost:${PORT}`));
})();
