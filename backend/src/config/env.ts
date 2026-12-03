import 'dotenv/config';
import { z } from 'zod';

const productionFrontendOrigin = 'https://new-news-noticias.vercel.app';

const envSchema = z.object({
	DATABASE_URL: z.string().min(1),
	NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
	JWT_SECRET: z.string().min(32).default('development-only-access-secret-change-before-deploy'),
	JWT_REFRESH_SECRET: z.string().min(32).default('development-only-refresh-secret-change-before-deploy'),
	PORT: z.coerce.number().int().min(1).max(65535).default(3000),
	USE_REDIS: z
		.preprocess((value) => {
			if (typeof value !== 'string') return value;
			return !['false', '0', 'no', 'off'].includes(value.trim().toLowerCase());
		}, z.boolean())
		.default(true),
	REDIS_URL: z.string().default('redis://localhost:6379'),
	CORS_ORIGINS: z.string().default('http://localhost:8080,http://localhost:5173').transform((value) => {
		const origins = value.split(',').map((origin) => origin.trim()).filter(Boolean);
		if (!origins.includes(productionFrontendOrigin)) origins.push(productionFrontendOrigin);
		return [...new Set(origins)].join(',');
	}),
	CURRENTS_API_KEY: z.string().optional(),
}).superRefine((config, context) => {
	if (config.NODE_ENV === 'production' && (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET)) {
		context.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'JWT_SECRET e JWT_REFRESH_SECRET devem ser configurados em produção.' });
	}
});

export const env = envSchema.parse(process.env);
