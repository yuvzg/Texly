import { Redis } from 'ioredis';
import { getDbClient, type DatabaseInstance } from '@texly/db';
import { env, type ServerEnv } from './config/env.js';
import { logger } from './logging/logger.js';
import {
  PasswordService,
  JwtService,
  SessionService,
  SessionsRepository,
  VerificationTokensRepository,
  BreachedPasswordClient,
} from './modules/auth/index.js';
import { UsersRepository, UserSettingsRepository } from './modules/users/index.js';
import { WorkspacesRepository } from './modules/workspaces/workspaces.repository.js';
import {
  EmailService,
  NodemailerEmailSender,
  MockEmailSender,
  type EmailSender,
} from './modules/email/email.service.js';
import {
  RateLimiter,
  MemoryRateLimitStore,
  RedisRateLimitStore,
  type RateLimitStore,
} from './http/middleware/rate-limiter.js';
import {
  type IdempotencyStore,
  MemoryIdempotencyStore,
  RedisIdempotencyStore,
} from './infrastructure/cache/idempotency.js';
import { checkDbHealth } from '@texly/db';
import { AuthService } from './modules/auth/auth.service.js';
import { AuthController } from './modules/auth/auth.controller.js';
import { UsersController } from './modules/users/users.controller.js';
import { createAuthMiddleware, validateOriginMiddleware } from './http/middleware/auth.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import {
  type StorageService,
  S3StorageService,
  MemoryStorageService,
} from './infrastructure/storage/index.js';
import { CompileQueueService } from './infrastructure/queues/compile-queue.service.js';
import { AIQueueService } from './infrastructure/queues/ai-queue.service.js';
import { RealtimeEmitter } from './realtime/realtime-emitter.js';
import {
  AIProviderRegistry,
  AIRepository,
  AIService,
  AIController,
  AIWorker,
  AIReconciler,
  createAIRouter,
  createProjectAIRouter,
  createDocumentAIProposalsRouter,
} from './modules/ai/index.js';
import type { LLMProvider } from '@texly/llm';
import {
  CompilationsRepository,
  CompilationsService,
  CompilationsController,
  CompilationsWorker,
  CompilationsReconciler,
  CompilationsRetention,
  createProjectCompilationsRouter,
  createCompilationsRouter,
} from './modules/compilations/index.js';
import {
  DocumentsRepository,
  DocumentsService,
  DocumentsController,
  createDocumentsRouter,
} from './modules/documents/index.js';
import {
  ProjectsRepository,
  ProjectsCollaborationRepository,
  ProjectsService,
  ProjectsController,
  createProjectsRouter,
} from './modules/projects/index.js';
import {
  FilesRepository,
  FilesService,
  FilesController,
  createFilesRouter,
} from './modules/files/index.js';
import {
  AssetsRepository,
  AssetsService,
  AssetsController,
  createAssetsRouter,
} from './modules/assets/index.js';
import { WorkspacesController, createWorkspacesRouter } from './modules/workspaces/index.js';

export interface ContainerDependencies {
  db?: DatabaseInstance | undefined;
  redisClient?: Redis | undefined;
  emailSender?: EmailSender | undefined;
  rateLimitStore?: RateLimitStore | undefined;
  idempotencyStore?: IdempotencyStore | undefined;
  storageService?: StorageService | undefined;
  compileQueueService?: CompileQueueService | undefined;
  aiQueueService?: AIQueueService | undefined;
  aiProviders?: LLMProvider[] | undefined;
  realtimeEmitter?: RealtimeEmitter | undefined;
  envOverrides?: Partial<ServerEnv> | undefined;
}

export function buildContainer(dependencies: ContainerDependencies = {}) {
  const currentEnv = { ...env, ...(dependencies.envOverrides ?? {}) };
  const db = dependencies.db ?? getDbClient();

  // Rate limiting & idempotency store
  let rateLimitStore: RateLimitStore;
  let idempotencyStore: IdempotencyStore;
  let sharedRedisClient: Redis | undefined = dependencies.redisClient;
  if (dependencies.rateLimitStore) {
    rateLimitStore = dependencies.rateLimitStore;
    idempotencyStore = dependencies.idempotencyStore ?? new MemoryIdempotencyStore();
  } else if (currentEnv.NODE_ENV === 'test') {
    rateLimitStore = new MemoryRateLimitStore();
    idempotencyStore = dependencies.idempotencyStore ?? new MemoryIdempotencyStore();
  } else {
    try {
      const redisClient =
        dependencies.redisClient ??
        new Redis(currentEnv.REDIS_URL, {
          maxRetriesPerRequest: 1,
        });
      if (!dependencies.redisClient) {
        redisClient.on('error', (err) => logger.warn({ err }, 'Redis rate limit client error'));
      }
      sharedRedisClient = redisClient;
      rateLimitStore = new RedisRateLimitStore(redisClient);
      idempotencyStore = dependencies.idempotencyStore ?? new RedisIdempotencyStore(redisClient);
    } catch {
      rateLimitStore = new MemoryRateLimitStore();
      idempotencyStore = dependencies.idempotencyStore ?? new MemoryIdempotencyStore();
    }
  }

  const rateLimiter = new RateLimiter(rateLimitStore);

  // Email delivery
  let emailSender: EmailSender;
  if (dependencies.emailSender) {
    emailSender = dependencies.emailSender;
  } else if (currentEnv.NODE_ENV === 'test') {
    emailSender = new MockEmailSender();
  } else {
    emailSender = new NodemailerEmailSender({
      host: currentEnv.SMTP_HOST,
      port: currentEnv.SMTP_PORT,
      secure: currentEnv.SMTP_SECURE,
      user: currentEnv.SMTP_USER,
      pass: currentEnv.SMTP_PASS,
      from: currentEnv.EMAIL_FROM,
    });
  }

  const emailService = new EmailService(emailSender, currentEnv.APP_URL);

  // Storage Service
  let storageService: StorageService;
  if (dependencies.storageService) {
    storageService = dependencies.storageService;
  } else if (currentEnv.STORAGE_DRIVER === 'memory' || currentEnv.NODE_ENV === 'test') {
    storageService = new MemoryStorageService(currentEnv.S3_PROJECTS_BUCKET);
  } else {
    const s3 = new S3StorageService({
      endpoint: currentEnv.S3_ENDPOINT,
      region: currentEnv.S3_REGION,
      accessKeyId: currentEnv.S3_ACCESS_KEY_ID,
      secretAccessKey: currentEnv.S3_SECRET_ACCESS_KEY,
      bucket: currentEnv.S3_PROJECTS_BUCKET,
      forcePathStyle: currentEnv.S3_FORCE_PATH_STYLE,
    });
    void s3.ensureBucketExists();
    storageService = s3;
  }

  // Realtime & Queue Services
  const realtimeEmitter = dependencies.realtimeEmitter ?? new RealtimeEmitter();
  const compileQueueService =
    dependencies.compileQueueService ??
    new CompileQueueService({
      connection: {
        url: currentEnv.REDIS_URL,
      },
      redisPublisher: sharedRedisClient,
    });
  const aiQueueService =
    dependencies.aiQueueService ??
    new AIQueueService({
      connection: {
        url: currentEnv.REDIS_URL,
      },
      redisPublisher: sharedRedisClient,
    });

  const aiProviderRegistry = new AIProviderRegistry(
    {
      openaiApiKey: currentEnv.OPENAI_API_KEY,
      anthropicApiKey: currentEnv.ANTHROPIC_API_KEY,
      geminiApiKey: currentEnv.GEMINI_API_KEY,
      openrouterApiKey: currentEnv.OPENROUTER_API_KEY,
      openrouterBaseUrl: currentEnv.OPENROUTER_BASE_URL,
      openrouterHttpReferer: currentEnv.APP_URL,
      openrouterAppTitle: 'Texly',
    },
    dependencies.aiProviders ?? [],
  );

  // Repositories
  const usersRepo = new UsersRepository(db.client);
  const userSettingsRepo = new UserSettingsRepository(db.client);
  const sessionsRepo = new SessionsRepository(db.client);
  const verificationTokensRepo = new VerificationTokensRepository(db.client);
  const workspacesRepo = new WorkspacesRepository(db.client);
  const compilationsRepo = new CompilationsRepository(db.client);
  const documentsRepo = new DocumentsRepository(db.client);
  const filesRepo = new FilesRepository(db.client);
  const projectsRepo = new ProjectsRepository(db.client);
  const aiRepo = new AIRepository(db.client);

  // Password & Breached check
  const breachedPasswordChecker = new BreachedPasswordClient({
    enabled: currentEnv.PWNED_PASSWORDS_ENABLED,
  });

  const passwordService = new PasswordService({
    memoryCost: currentEnv.ARGON2_MEMORY_COST,
    timeCost: currentEnv.ARGON2_TIME_COST,
    parallelism: currentEnv.ARGON2_PARALLELISM,
    breachedPasswordChecker,
  });

  // JWT Service
  const jwtService = new JwtService({
    issuer: currentEnv.JWT_ISSUER,
    audience: currentEnv.JWT_AUDIENCE,
    expiresInSeconds: currentEnv.JWT_ACCESS_TTL_SECONDS,
    activeKid: currentEnv.JWT_ACTIVE_KID,
    privateKeyPem: currentEnv.JWT_PRIVATE_KEY_PEM,
    publicKeyPem: currentEnv.JWT_PUBLIC_KEY_PEM,
    additionalPublicKeys: currentEnv.JWT_ADDITIONAL_PUBLIC_KEYS,
  });

  // Session Service
  const sessionService = new SessionService(db.client, sessionsRepo, usersRepo, {
    refreshTokenTtlDays: currentEnv.REFRESH_TOKEN_TTL_DAYS,
    maxActiveSessions: 10,
  });

  // Auth Service
  const authService = new AuthService(
    db.client,
    usersRepo,
    userSettingsRepo,
    sessionsRepo,
    verificationTokensRepo,
    workspacesRepo,
    passwordService,
    jwtService,
    sessionService,
    emailService,
    rateLimiter,
    {
      jwtAccessTtlSeconds: currentEnv.JWT_ACCESS_TTL_SECONDS,
      refreshTokenTtlDays: currentEnv.REFRESH_TOKEN_TTL_DAYS,
    },
  );

  // Compilation Service
  const compilationsService = new CompilationsService(
    db.client,
    compilationsRepo,
    storageService,
    compileQueueService,
    realtimeEmitter,
    {
      imageTag: currentEnv.COMPILATION_IMAGE_TAG,
      limitsVersion: currentEnv.COMPILATION_LIMITS_VERSION,
    },
  );

  const documentsService = new DocumentsService(documentsRepo, realtimeEmitter);
  const filesService = new FilesService(filesRepo, realtimeEmitter);
  const assetsRepo = new AssetsRepository(db.client);
  const assetsService = new AssetsService(assetsRepo, storageService, realtimeEmitter);
  const projectsCollabRepo = new ProjectsCollaborationRepository(db.client);
  const projectsService = new ProjectsService(
    projectsRepo,
    workspacesRepo,
    projectsCollabRepo,
    realtimeEmitter,
    emailService,
    currentEnv.CORS_ALLOWED_ORIGINS[0] ?? 'http://localhost:3000',
  );

  // Cookie configuration
  const cookieOptions = {
    secure: currentEnv.COOKIE_SECURE,
    domain: currentEnv.COOKIE_DOMAIN,
    maxAgeDays: currentEnv.REFRESH_TOKEN_TTL_DAYS,
  };

  // Controllers
  const authController = new AuthController(authService, cookieOptions);
  const usersController = new UsersController(usersRepo, userSettingsRepo, workspacesRepo);
  const compilationsController = new CompilationsController(compilationsService, idempotencyStore);
  const documentsController = new DocumentsController(documentsService);
  const filesController = new FilesController(filesService);
  const assetsController = new AssetsController(assetsService);
  const projectsController = new ProjectsController(projectsService);
  const workspacesController = new WorkspacesController(workspacesRepo, realtimeEmitter);

  // Compilation Background Workers & Jobs
  const compilationsWorker = new CompilationsWorker(
    db.client,
    compilationsRepo,
    storageService,
    realtimeEmitter,
    { url: currentEnv.REDIS_URL },
  );
  const compilationsReconciler = new CompilationsReconciler(
    compilationsRepo,
    compileQueueService,
    realtimeEmitter,
  );
  const compilationsRetention = new CompilationsRetention(db.client, storageService);

  const aiService = new AIService(
    db.client,
    aiRepo,
    aiQueueService,
    realtimeEmitter,
    aiProviderRegistry,
    {
      defaultProvider: currentEnv.LLM_DEFAULT_PROVIDER,
      defaultModel: currentEnv.LLM_DEFAULT_MODEL,
      fallbackModel: currentEnv.LLM_FALLBACK_MODEL,
      dailyUserQuota: currentEnv.LLM_DAILY_USER_QUOTA,
      dailyWorkspaceQuotaMicros: BigInt(currentEnv.LLM_DAILY_WORKSPACE_QUOTA),
    },
  );
  const aiController = new AIController(aiService);
  const aiWorker = new AIWorker(
    db.client,
    aiRepo,
    aiProviderRegistry,
    realtimeEmitter,
    { url: currentEnv.REDIS_URL },
    {
      defaultProvider: currentEnv.LLM_DEFAULT_PROVIDER,
      fallbackModel: currentEnv.LLM_FALLBACK_MODEL,
      timeoutMs: currentEnv.LLM_TIMEOUT_MS,
      maxRetries: currentEnv.LLM_MAX_RETRIES,
      maxOutputTokens: currentEnv.LLM_MAX_OUTPUT_TOKENS,
    },
  );
  const aiReconciler = new AIReconciler(aiRepo, realtimeEmitter);

  // Middlewares
  const authMiddleware = createAuthMiddleware(jwtService, sessionService, usersRepo);
  const originMiddleware = validateOriginMiddleware(currentEnv.CORS_ALLOWED_ORIGINS);

  // Sub-routers
  const authRouter = createAuthRouter({
    authController,
    authMiddleware,
    originMiddleware,
    rateLimiter,
  });

  const usersRouter = createUsersRouter({
    usersController,
    authMiddleware,
  });

  const projectCompilationsRouter = createProjectCompilationsRouter({
    controller: compilationsController,
    authMiddleware,
    originMiddleware,
  });

  const compilationsRouter = createCompilationsRouter({
    controller: compilationsController,
    authMiddleware,
    originMiddleware,
  });

  const documentsRouter = createDocumentsRouter({
    controller: documentsController,
    authMiddleware,
    originMiddleware,
  });

  const filesRouter = createFilesRouter({
    controller: filesController,
    authMiddleware,
    originMiddleware,
  });

  const assetsRouter = createAssetsRouter({
    controller: assetsController,
    authMiddleware,
    originMiddleware,
  });

  const projectsRouter = createProjectsRouter({
    controller: projectsController,
    authMiddleware,
    originMiddleware,
    rateLimiter,
  });

  const workspacesRouter = createWorkspacesRouter({
    controller: workspacesController,
    authMiddleware,
    originMiddleware,
  });

  const aiRouter = createAIRouter({
    controller: aiController,
    authMiddleware,
    originMiddleware,
  });

  const projectAIRouter = createProjectAIRouter({
    controller: aiController,
    authMiddleware,
    originMiddleware,
  });

  const documentAIProposalsRouter = createDocumentAIProposalsRouter({
    controller: aiController,
    authMiddleware,
    originMiddleware,
  });

  const checkReadiness = async () => {
    const database = checkDbHealth();

    let redisHealthy = true;
    if (sharedRedisClient) {
      try {
        const pong = await sharedRedisClient.ping();
        redisHealthy = pong === 'PONG';
      } catch {
        redisHealthy = false;
      }
    }

    let storageHealthy = true;
    try {
      await storageService.head('__healthcheck__');
    } catch {
      storageHealthy = false;
    }

    const ready = database.connected && redisHealthy && storageHealthy;
    return {
      ready,
      checks: {
        database,
        redis: { connected: redisHealthy },
        storage: { connected: storageHealthy },
      },
    };
  };

  return {
    db,
    env: currentEnv,
    checkReadiness,
    emailSender,
    rateLimiter,
    storageService,
    compileQueueService,
    aiQueueService,
    aiProviderRegistry,
    realtimeEmitter,
    usersRepo,
    userSettingsRepo,
    sessionsRepo,
    verificationTokensRepo,
    workspacesRepo,
    compilationsRepo,
    documentsRepo,
    filesRepo,
    projectsRepo,
    aiRepo,
    passwordService,
    jwtService,
    sessionService,
    emailService,
    authService,
    compilationsService,
    documentsService,
    filesService,
    projectsService,
    aiService,
    authController,
    usersController,
    compilationsController,
    documentsController,
    filesController,
    projectsController,
    workspacesController,
    aiController,
    compilationsWorker,
    compilationsReconciler,
    compilationsRetention,
    aiWorker,
    aiReconciler,
    authMiddleware,
    originMiddleware,
    authRouter,
    usersRouter,
    projectCompilationsRouter,
    compilationsRouter,
    documentsRouter,
    filesRouter,
    assetsRouter,
    projectsRouter,
    workspacesRouter,
    aiRouter,
    projectAIRouter,
    documentAIProposalsRouter,
  };
}

export type AppContainer = ReturnType<typeof buildContainer>;
