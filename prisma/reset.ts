import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { seedDatabase } from "./seed";

const prisma = new PrismaClient();

async function resetDatabase() {
  console.log("Đang xóa dữ liệu cũ trong SQLite...");
  await prisma.ticketEvent.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.user.deleteMany();
  await prisma.$executeRawUnsafe(
    `DELETE FROM sqlite_sequence WHERE name IN ('users', 'tickets', 'ticket_events')`
  );
  await seedDatabase();
}

resetDatabase()
  .catch((err) => {
    console.error("Lỗi khi reset dữ liệu:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
