import 'dotenv/config';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '../generated/prisma/client.js';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to run the seed');
}

const pool = new Pool({
    connectionString: databaseUrl,
    max: 1,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const categories = [
    { name: 'general', label: 'Geral', icon: '📰' },
    { name: 'entertainment', label: 'Entretenimento', icon: '🎨' },
    { name: 'society', label: 'Sociedade', icon: '🏠' },
    { name: 'science_technology', label: 'Tecnologia', icon: '💻' },
    { name: 'politics_government', label: 'Política e Governo', icon: '🏠' },
    { name: 'economy_business_finance', label: 'Finanças', icon: '💰' },
    { name: 'arts_culture_entertainment', label: 'Entretenimento', icon: '🎨' },
    { name: 'lifestyle_leisure', label: 'Lazer', icon: '🏠' },
    { name: 'sport', label: 'Esportes', icon: '🏀' },
    { name: 'crime_law_justice', label: 'Justiça', icon: '🛡️' },
    { name: 'education', label: 'Educação', icon: '🎓' },
    { name: 'health_medicine', label: 'Saúde', icon: '💉' },
    { name: 'environment_sustainability', label: 'Meio Ambiente', icon: '🌱' },
    { name: 'travel_tourism', label: 'Viagem e Turismo', icon: '🗺️' },
    { name: 'culture_leisure', label: 'Cultura e Lazer', icon: '🎨' },
];

const tags = [
    { name: 'Inteligência Artificial', slug: 'inteligencia-artificial' },
    { name: 'Startups', slug: 'startups' },
    { name: 'Mercado Financeiro', slug: 'mercado-financeiro' },
    { name: 'Inovação', slug: 'inovacao' },
    { name: 'Cibersegurança', slug: 'ciberseguranca' },
    { name: 'Brasil', slug: 'brasil' },
    { name: 'Mundo', slug: 'mundo' },
    { name: 'Ciência', slug: 'ciencia' },
];

async function main() {
    console.log('🌱 Iniciando seed do banco de dados NewsHub...');

    // Remove notícias de demonstração deixadas por versões anteriores do seed.
    await prisma.news.deleteMany({
        where: { url: { in: [
            'https://newshub.com/tech/ia-2026-avancos',
            'https://newshub.com/economy/mercados-financeiros-2026',
            'https://newshub.com/tech/ciberseguranca-novas-regras',
        ] } },
    });

    // 1. Criar Categorias
    for (const category of categories) {
        await prisma.category.upsert({
            where: { name: category.name },
            update: { label: category.label, icon: category.icon },
            create: category,
        });
    }
    console.log(`✅ ${categories.length} categorias cadastradas/atualizadas.`);

    // 2. Criar Tags
    for (const tag of tags) {
        await prisma.tag.upsert({
            where: { slug: tag.slug },
            update: { name: tag.name },
            create: tag,
        });
    }
    console.log(`✅ ${tags.length} tags cadastradas/atualizadas.`);

    // 3. Criar uma conta ADMIN somente quando credenciais privadas forem fornecidas.
    // Desativa as contas de demonstração antigas, que tinham credenciais públicas fixas.
    await prisma.user.updateMany({
        where: { email: { in: ['admin@newshub.com', 'leitor@newshub.com'] } },
        data: { isActive: false },
    });
    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (adminEmail && adminPassword) {
        if (adminPassword.length < 12) throw new Error('ADMIN_PASSWORD deve ter ao menos 12 caracteres.');
        const hashedPassword = await bcrypt.hash(adminPassword, 12);
        await prisma.user.upsert({
            where: { email: adminEmail },
            update: { isActive: true, role: Role.ADMIN, name: 'Administrador New News', password: hashedPassword },
            create: {
                name: 'Administrador New News',
                email: adminEmail,
                password: hashedPassword,
                role: Role.ADMIN,
                isActive: true,
                preferences: { create: { theme: 'system', emailNotifications: true, newsletter: false, favoriteCategories: [] } },
            },
        });
        console.log('✅ Conta administrativa configurada a partir das variáveis privadas.');
    } else {
        console.log('ℹ️ Conta administrativa ignorada; configure ADMIN_EMAIL e ADMIN_PASSWORD para criá-la.');
    }

    console.log('🎉 Seed finalizado com êxito!');
}

main()
    .catch((e) => {
        console.error('❌ Erro durante execução do seed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
