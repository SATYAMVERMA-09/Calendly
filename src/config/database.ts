import { PrismaClient } from '../../generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';
import { DATABASE_URL } from './env.js';

const adapter = new PrismaPg({
    connectionString: DATABASE_URL
})

export const prisma = new PrismaClient({
    adapter,
})

export async function connectDatabase() {
    try {
        await prisma.$connect();
        await prisma.$queryRaw`SELECT 1`; // Test the connection
        console.log('[Database]: Connected successfully');  
    } catch (error) {
        //console.error('[Database]: Failed to connect', error);
        throw new Error(`[Database]: Failed to connect ${error}`);
        //process.exit(1);
    }
}