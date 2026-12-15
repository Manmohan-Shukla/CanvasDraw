import { PrismaClient } from "./generated/prisma/index.js";

const globalForPrisma = globalThis;

export const prismaClient =
  globalForPrisma.prismaClient ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaClient = prismaClient;
}