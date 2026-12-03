import { PrismaService } from '../PrismaService.js';
import { Category } from '../../models/entities/Category.js';
import { NormalizedNews } from './NewsNormalizer.js';
import { CategoryMapper } from '../../mappers/CategoryMapper.js';
import { generateSlug } from '../../utils/slug.js';

export class NewsRepository {
	private readonly prisma: PrismaService;
	private categories: ReadonlyArray<Category> = Object.freeze([]);
	private categoriesInitialization?: Promise<void>;

	constructor(prisma: PrismaService = PrismaService.getInstance()) {
		this.prisma = prisma;
	}

	async initialize(): Promise<void> {
		if (!this.categoriesInitialization) {
			this.categoriesInitialization = this.loadCategories();
		}

		await this.categoriesInitialization;
	}

	private async loadCategories(): Promise<void> {
		const categories = (await this.prisma.category.findMany()).map(CategoryMapper.fromPrisma);
		this.categories = Object.freeze(categories);
	}

	private async getCategoryId(categoryName: string): Promise<string> {
		const category = this.categories.find((cat) => cat.getName() === categoryName);
		if (category) return category.getId();

		const knownCategories: Record<string, { label: string; icon: string }> = {
			general: { label: 'Geral', icon: '📰' },
			entertainment: { label: 'Entretenimento', icon: '🎨' },
			society: { label: 'Sociedade', icon: '🏠' },
			science_technology: { label: 'Tecnologia', icon: '💻' },
			politics_government: { label: 'Política e Governo', icon: '🏠' },
			economy_business_finance: { label: 'Finanças', icon: '💰' },
			arts_culture_entertainment: { label: 'Entretenimento', icon: '🎨' },
			lifestyle_leisure: { label: 'Lazer', icon: '🏠' },
			sport: { label: 'Esportes', icon: '🏀' },
			crime_law_justice: { label: 'Justiça', icon: '🛡️' },
			education: { label: 'Educação', icon: '🎓' },
			health_medicine: { label: 'Saúde', icon: '💉' },
			environment_sustainability: { label: 'Meio Ambiente', icon: '🌱' },
			travel_tourism: { label: 'Viagem e Turismo', icon: '🗺️' },
			culture_leisure: { label: 'Cultura e Lazer', icon: '🎨' },
		};
		const metadata = knownCategories[categoryName] ?? {
			label: categoryName.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
			icon: '📰',
		};
		const createdCategory = await this.prisma.category.upsert({
			where: { name: categoryName },
			update: {},
			create: { name: categoryName, ...metadata },
			select: { id: true },
		});
		return createdCategory.id;
	}

	async saveMany(newsItems: NormalizedNews[]) {
		await this.initialize();

		const itemsWithUrls = newsItems.map((item) => {
			if (!item.url) {
				throw new Error(`Notícia sem URL não pode ser persistida: ${item.title ?? 'sem título'}`);
			}
			return { ...item, url: item.url };
		});
		const existingNews = await this.prisma.news.findMany({
			where: { url: { in: itemsWithUrls.map((item) => item.url) } },
			select: { url: true },
		});
		const existingUrls = new Set(existingNews.map((item) => item.url));
		const batchUrls = new Set<string>();
		const data = itemsWithUrls
			.filter((item) => {
				if (existingUrls.has(item.url) || batchUrls.has(item.url)) {
					return false;
				}
				batchUrls.add(item.url);
				return true;
			})
			.map(async (item) => {
				const title = item.title || item.description || '';
				const slug = item.slug || generateSlug(title);

				return {
					...(item.id ? { id: item.id } : {}),
					categoryId: await this.getCategoryId(item.category),
					title,
					slug,
					description: item.description || '',
					url: item.url,
					author: item.author,
					imageUrl: item.image_url || 'https://via.placeholder.com/800x400',
					language: item.language || 'pt-BR',
					source: item.source,
					publishedAt: item.published_at,
				};
			});
		const resolvedData = await Promise.all(data);
		const result = resolvedData.length === 0 ? { count: 0 } : await this.prisma.news.createMany({ data: resolvedData });
		console.log(`✅ ${result.count} notícias salvas no banco de dados.`);
		return result;
	}
}
