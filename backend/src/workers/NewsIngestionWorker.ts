import { NewsIngestionPipeline } from '../services/newsIngestion/NewsIngestionPipeline.js';
import type { CacheProvider } from '../services/cache/CacheProvider.js';
import { getSharedCacheProvider } from '../services/cache/createCacheProvider.js';

export const NEWS_INGESTION_INTERVAL_MS = 60 * 60 * 1000;

export interface NewsIngestionExecutor {
	execute(): Promise<void>;
}

export class NewsIngestionWorker {
	private ingestionTimer?: ReturnType<typeof setInterval>;
	private isRunning = false;

	constructor(
		private readonly pipeline: NewsIngestionExecutor = new NewsIngestionPipeline(),
		private readonly intervalMs: number = NEWS_INGESTION_INTERVAL_MS,
	) {}

	public start(runImmediately = true): void {
		if (!this.ingestionTimer) {
			this.ingestionTimer = setInterval(() => {
				void this.runScheduled();
			}, this.intervalMs);

			console.log(
				`⏱️  Ingestão de notícias agendada para rodar a cada ${this.intervalMs / 60_000} minutos.`,
			);
		}

		if (runImmediately) void this.runScheduled();
	}

	public stop(): void {
		if (!this.ingestionTimer) {
			return;
		}

		clearInterval(this.ingestionTimer);
		this.ingestionTimer = undefined;
	}

	/** Runs one ingestion immediately, independently of the scheduled interval. */
	public async runNow(): Promise<boolean> {
		if (this.isRunning) {
			return false;
		}

		this.isRunning = true;
		try {
			await this.pipeline.execute();
		} finally {
			this.isRunning = false;
		}
		return true;
	}

	private async runScheduled(): Promise<void> {
		try {
			await this.runNow();
		} catch (error) {
			console.error('❌ Erro na ingestão de notícias:', error);
		}
	}
}

export function createNewsIngestionWorker(cache?: CacheProvider): NewsIngestionWorker {
	return new NewsIngestionWorker(new NewsIngestionPipeline(cache ?? getSharedCacheProvider()));
}

let newsIngestionWorker: NewsIngestionWorker | undefined;

export function getNewsIngestionWorker(): NewsIngestionWorker {
	if (!newsIngestionWorker) {
		newsIngestionWorker = createNewsIngestionWorker();
	}

	return newsIngestionWorker;
}
