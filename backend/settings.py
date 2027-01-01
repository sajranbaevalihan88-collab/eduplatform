import os
from pathlib import Path
import dj_database_url
# Для MariaDB (MySQL) как настоящей БД
try:
    import pymysql
    pymysql.install_as_MySQLdb()
except ImportError:
    pass

BASE_DIR = Path(__file__).resolve().parent.parent

# Автозагрузка .env из корня проекта (чтобы DEBUG=True и ключи подхватывались без ручного экспорта)
_env_file = BASE_DIR / '.env'
if _env_file.exists():
    try:
        for _line in _env_file.read_text(encoding='utf-8').splitlines():
            _line = _line.strip()
            if _line and not _line.startswith('#') and '=' in _line:
                _k, _v = _line.split('=', 1)
                os.environ.setdefault(_k.strip(), _v.strip())
    except Exception:
        pass

# --- Security: DEBUG парсится ДО проверки SECRET_KEY ---
DEBUG = os.environ.get('DEBUG', 'False').strip().lower() in ('1', 'true', 'yes')

_default_secret = 'dev-secret-key-change-in-production-edu-platform-2026'
SECRET_KEY = os.environ.get('DJANGO_SECRET_KEY', _default_secret)
if not DEBUG:
    if not os.environ.get('DJANGO_SECRET_KEY') or SECRET_KEY == _default_secret or len(SECRET_KEY) < 32:
        raise ValueError("DJANGO_SECRET_KEY must be set (>= 32 chars, non-default) in production")

# --- ALLOWED_HOSTS без wildcard '*' ---
_allowed_default = 'localhost,127.0.0.1,.onrender.com'
ALLOWED_HOSTS = [h.strip() for h in os.environ.get('ALLOWED_HOSTS', _allowed_default).split(',') if h.strip()]
# никогда не добавлять '*' автоматически
if DEBUG and 'testserver' not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append('testserver')

INSTALLED_APPS = [
    'daphne',  # первым: WebSocket live-запуск кода (ws/run) для редактора
    'channels',
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'django.contrib.postgres',  # для SearchVector, Trigram, JSONB
    'rest_framework',
    'rest_framework_simplejwt.token_blacklist',
    'drf_spectacular',
    'corsheaders',
    'django_filters',
    'apps.accounts',
    'apps.catalog',
    'apps.content',
    'apps.assessments',
    'apps.lessons',
    'apps.code',
    'apps.board',
    'apps.classroom',
    'apps.school',
    'apps.messages',
    'apps.portfolio',
    'apps.notes',
    'apps.word',
    'apps.lingua',
    'apps.duolingo',
]

MIDDLEWARE = [
    'backend.middleware.RequestIDMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.middleware.gzip.GZipMiddleware',
    'backend.middleware.SecurityHeadersMiddleware',
    'backend.middleware.AdminLoginThrottleMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'backend.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'backend.wsgi.application'
ASGI_APPLICATION = 'backend.asgi.application'

# Database — ТОПОВАЯ СВЯЗКА: PostgreSQL 16 + Redis + pgvector
# Приоритет: 1) DATABASE_URL (Render/Supabase/Neon Postgres — топ), 2) Локальная PostgreSQL 16 (топ), 3) MariaDB fallback, 4) SQLite только USE_SQLITE=1
# Топ-фичи: JSONB для blocks/slides, SearchVector для поиска, Trigram, HStore, pgvector
DATABASE_URL = os.environ.get('DATABASE_URL')
USE_SQLITE = os.environ.get('USE_SQLITE', '0') == '1'
USE_MARIADB = os.environ.get('USE_MARIADB', '0') == '1'

if DATABASE_URL:
    # Топ: Render/Supabase/Neon Postgres 16 + pgvector + PostGIS (DB_SSL_REQUIRE=0 для локального Docker Postgres)
    _db_ssl = os.environ.get('DB_SSL_REQUIRE', '1').strip().lower() not in ('0', 'false', 'no')
    DATABASES = {'default': dj_database_url.parse(DATABASE_URL, conn_max_age=600, ssl_require=_db_ssl, conn_health_checks=True)}
    DATABASES['default']['ATOMIC_REQUESTS'] = os.environ.get('DB_ATOMIC_REQUESTS', '0').strip().lower() in ('1', 'true', 'yes')
    DATABASES['default']['CONN_MAX_AGE'] = 600
elif USE_SQLITE:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',
        }
    }
elif USE_MARIADB:
    # Fallback MariaDB (реальный сервер, не файл) — если Postgres нет
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.mysql',
            'NAME': os.environ.get('MARIADB_DB', 'eduplatform'),
            'USER': os.environ.get('MARIADB_USER', 'edu'),
            'PASSWORD': os.environ.get('MARIADB_PASSWORD', 'edu_password_change_me'),
            'HOST': os.environ.get('MARIADB_HOST', '127.0.0.1'),
            'PORT': os.environ.get('MARIADB_PORT', '3306'),
            'OPTIONS': {'charset': 'utf8mb4', 'init_command': "SET NAMES 'utf8mb4' COLLATE 'utf8mb4_unicode_ci'", 'use_unicode': True},
            'CONN_MAX_AGE': 600,
        }
    }
else:
    # Топ по умолчанию: PostgreSQL 16 локально (через Docker или winget)
    # Если Postgres не запущен — автоматически попробует MariaDB, затем покажет ошибку с инструкцией
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': os.environ.get('POSTGRES_DB', 'eduplatform'),
            'USER': os.environ.get('POSTGRES_USER', 'edu'),
            'PASSWORD': os.environ.get('POSTGRES_PASSWORD', 'edu_password_change_me'),
            'HOST': os.environ.get('POSTGRES_HOST', '127.0.0.1'),
            'PORT': os.environ.get('POSTGRES_PORT', '5432'),
            'CONN_MAX_AGE': 600,
            'CONN_HEALTH_CHECKS': True,
            'OPTIONS': {
                'connect_timeout': 5,
            },
        }
    }

# Fallback на MariaDB если Postgres недоступен локально (без Docker)
if not DATABASE_URL and not USE_SQLITE and not USE_MARIADB:
    # проверяем доступность Postgres
    import socket
    def _is_port_open(host, port):
        try:
            with socket.create_connection((host, int(port)), timeout=1):
                return True
        except OSError:
            return False
    pg_host = os.environ.get('POSTGRES_HOST', '127.0.0.1')
    pg_port = os.environ.get('POSTGRES_PORT', '5432')
    if not _is_port_open(pg_host, pg_port):
        maria_host = os.environ.get('MARIADB_HOST', '127.0.0.1')
        maria_port = os.environ.get('MARIADB_PORT', '3306')
        if _is_port_open(maria_host, maria_port):
            # Postgres нет — используем реальный MariaDB как fallback (тоже не файл)
            DATABASES = {
                'default': {
                    'ENGINE': 'django.db.backends.mysql',
                    'NAME': os.environ.get('MARIADB_DB', 'eduplatform'),
                    'USER': os.environ.get('MARIADB_USER', 'edu'),
                    'PASSWORD': os.environ.get('MARIADB_PASSWORD', 'edu_password_change_me'),
                    'HOST': maria_host,
                    'PORT': maria_port,
                    'OPTIONS': {'charset': 'utf8mb4', 'init_command': "SET NAMES 'utf8mb4' COLLATE 'utf8mb4_unicode_ci'", 'use_unicode': True},
                    'CONN_MAX_AGE': 600,
                }
            }
        else:
            # Если локально не запущены ни Postgres, ни MariaDB — fallback на SQLite для быстрого старта
            DATABASES = {
                'default': {
                    'ENGINE': 'django.db.backends.sqlite3',
                    'NAME': BASE_DIR / 'db.sqlite3',
                }
            }

# Крутилки нагрузки через env (для замеров и продакшена).
# PG_CONN_MAX_AGE=0 — закрывать коннект после каждого запроса: при сотнях
# потоков не упираемся в max_connections Postgres (см. нагрузочные тесты).
DATABASES['default']['CONN_MAX_AGE'] = int(os.environ.get(
    'PG_CONN_MAX_AGE', DATABASES['default'].get('CONN_MAX_AGE', 600) or 600))

# PgBouncer transaction pooling (POOL_MODE=transaction) ОБЯЗАТЕЛЬНО требует
# DISABLE_SERVER_SIDE_CURSORS=True и CONN_MAX_AGE=0, иначе .iterator() падает под нагрузкой.
USE_PGBOUNCER = os.environ.get('USE_PGBOUNCER', '0').strip().lower() in ('1', 'true', 'yes')
if USE_PGBOUNCER:
    DATABASES['default']['DISABLE_SERVER_SIDE_CURSORS'] = True
    DATABASES['default']['CONN_MAX_AGE'] = 0

# Cache — Redis для топа (если REDIS_URL задан и Redis доступен), иначе LocMem
REDIS_URL = os.environ.get('REDIS_URL')
if REDIS_URL:
    try:
        import django_redis  # noqa
        # пробуем подключиться, если нет — fallback
        import socket
        from urllib.parse import urlparse
        _parsed = urlparse(REDIS_URL)
        _host = _parsed.hostname or '127.0.0.1'
        _port = _parsed.port or 6379
        _can_connect = False
        try:
            with socket.create_connection((_host, int(_port)), timeout=1):
                _can_connect = True
        except OSError:
            _can_connect = False
        if _can_connect:
            CACHES = {
                'default': {
                    'BACKEND': 'django_redis.cache.RedisCache',
                    'LOCATION': REDIS_URL,
                    'OPTIONS': {
                        'CLIENT_CLASS': 'django_redis.client.DefaultClient',
                        'CONNECTION_POOL_KWARGS': {'max_connections': 50, 'retry_on_timeout': True},
                        'SOCKET_CONNECT_TIMEOUT': 2,
                        'SOCKET_TIMEOUT': 2,
                    },
                    'KEY_PREFIX': 'edu',
                }
            }
            SESSION_ENGINE = 'django.contrib.sessions.backends.cache'
            SESSION_CACHE_ALIAS = 'default'
        else:
            raise ImportError("Redis not reachable")
    except ImportError:
        CACHES = {
            'default': {
                'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
                'LOCATION': 'edu-local',
            }
        }
else:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'edu-local',
        }
    }

# Channels — Redis только если REDIS_URL задан
if REDIS_URL:
    try:
        import channels_redis  # noqa
        CHANNEL_LAYERS = {
            'default': {
                'BACKEND': 'channels_redis.core.RedisChannelLayer',
                'CONFIG': {'hosts': [REDIS_URL]},
            }
        }
    except ImportError:
        CHANNEL_LAYERS = {
            'default': {'BACKEND': 'channels.layers.InMemoryChannelLayer'}
        }
else:
    CHANNEL_LAYERS = {
        'default': {'BACKEND': 'channels.layers.InMemoryChannelLayer'}
    }

# Топ-фичи Postgres
# - JSONB уже используется для blocks/slides
# - Для поиска: SearchVector, TrigramSimilarity
# - Для векторного поиска: pgvector (расширение, ставится миграцией)
# - Для реплик: DATABASES['replica'] можно добавить
POSTGRES_EXTENSIONS = ['pg_trgm', 'btree_gin', 'vector']  # ставятся через CREATE EXTENSION

AUTH_USER_MODEL = 'accounts.User'

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator', 'OPTIONS': {'min_length': 8}},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'ru-ru'
TIME_ZONE = 'Asia/Bishkek'
USE_I18N = True
USE_TZ = True

STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'

MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

REST_FRAMEWORK = {
    'DEFAULT_SCHEMA_CLASS': 'drf_spectacular.openapi.AutoSchema',
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'apps.accounts.authentication.PasswordStampJWTAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticatedOrReadOnly',
    ],
    'DEFAULT_PAGINATION_CLASS': 'backend.pagination.DefaultPagination',
    'PAGE_SIZE': 20,
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle',
    ],
    # Доверяем только 1 прокси (Render/Nginx), чтобы подмена X-Forwarded-For не обходила троттлинг
    'NUM_PROXIES': int(os.environ.get('NUM_PROXIES', '1')),
    'DEFAULT_THROTTLE_RATES': {
        # класс 30+ человек жмёт одновременно (игры, тесты) — 120/мин душили даже 10 потоков
        'anon': os.environ.get('THROTTLE_ANON', '60/minute'),
        'user': os.environ.get('THROTTLE_USER', '600/minute'),
        'login': os.environ.get('THROTTLE_LOGIN', '20/minute'),
        'register': '10/minute',
        'password_change': '5/minute',
    },
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': __import__('datetime').timedelta(minutes=30),
    'REFRESH_TOKEN_LIFETIME': __import__('datetime').timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'AUTH_HEADER_TYPES': ('Bearer',),
}

# CORS — для прода укажи VITE_API_URL origin через env CORS_ALLOWED_ORIGINS (через запятую).
# По умолчанию разрешаем localhost для дев + любой https-origin не блокируем жёстко на уровне кода —
# продовая проверка всё равно через ALLOWED_HOSTS / JWT. Для Render/Вашего домена добавь env:
# CORS_ALLOWED_ORIGINS=https://your-frontend.onrender.com,https://your-api.onrender.com
CORS_ALLOW_ALL_ORIGINS = False
_default_cors = 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:4173,http://127.0.0.1:4173,http://localhost:3000'
CORS_ALLOWED_ORIGINS = [o.strip() for o in os.environ.get('CORS_ALLOWED_ORIGINS', _default_cors).split(',') if o.strip()]
CSRF_TRUSTED_ORIGINS = [
    o.strip()
    for o in os.environ.get('CSRF_TRUSTED_ORIGINS', ','.join(CORS_ALLOWED_ORIGINS)).split(',')
    if o.strip()
]
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_HEADERS = [
    'authorization',
    'content-type',
    'x-csrftoken',
    'x-requested-with',
]

# Security headers & deploy hardening
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SECURE_SSL_REDIRECT = os.environ.get('SECURE_SSL_REDIRECT', 'False').strip().lower() in ('1', 'true', 'yes')
PROXY_TERMINATES_SSL = os.environ.get('PROXY_TERMINATES_SSL', '1').strip().lower() in ('1', 'true', 'yes')
# drf_spectacular W001/W002 only warn on legacy @api_view functions lacking explicit serializer hints;
# keep ALL Django security checks strictly enforced!
SILENCED_SYSTEM_CHECKS = ['drf_spectacular.W001', 'drf_spectacular.W002']
if not DEBUG and PROXY_TERMINATES_SSL and not SECURE_SSL_REDIRECT:
    # Caddy / reverse-proxy terminates TLS and redirects HTTP -> HTTPS (308); document W008 explicitly.
    SILENCED_SYSTEM_CHECKS.append('security.W008')
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = 'same-origin'
SECURE_CROSS_ORIGIN_OPENER_POLICY = 'same-origin'
X_FRAME_OPTIONS = 'DENY'
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = False
SECURE_HSTS_SECONDS = 31536000 if not DEBUG else 0
SECURE_HSTS_INCLUDE_SUBDOMAINS = not DEBUG
SECURE_HSTS_PRELOAD = not DEBUG

APP_VERSION = os.environ.get('APP_VERSION', '2.0.0').strip() or '2.0.0'
ADMIN_URL_PATH = (os.environ.get('ADMIN_URL_PATH', 'admin/').strip('/') or 'admin') + '/'
ENABLE_API_DOCS = os.environ.get('ENABLE_API_DOCS', '1' if DEBUG else '0').strip().lower() in ('1', 'true', 'yes')
SLOW_REQUEST_THRESHOLD_MS = int(os.environ.get('SLOW_REQUEST_THRESHOLD_MS', '1500'))

SPECTACULAR_SETTINGS = {
    'TITLE': 'EduPlatform API',
    'DESCRIPTION': 'REST API образовательной экосистемы EduPlatform (уроки, классы, тесты, Э-Күндөлүк, BilimLingua, курсы 1000 уровней, 3D-лаборатории).',
    'VERSION': APP_VERSION,
    'SERVE_INCLUDE_SCHEMA': False,
    'COMPONENT_SPLIT_REQUEST': True,
    'DISABLE_ERRORS_AND_WARNINGS': True,
}

# File upload limits — в RAM держим до 2MB, более крупные (до 100MB PPTX) пишутся на диск потоково
FILE_UPLOAD_MAX_MEMORY_SIZE = 2 * 1024 * 1024
DATA_UPLOAD_MAX_MEMORY_SIZE = 20 * 1024 * 1024
# Allowed extensions
ALLOWED_UPLOAD_EXTENSIONS = ['.pptx','.ppt','.docx','.doc','.xlsx','.xls','.pdf','.png','.jpg','.jpeg','.gif','.webp','.txt','.md','.csv']
ALLOWED_UPLOAD_MIMES = [
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/pdf',
    'image/png','image/jpeg','image/gif','image/webp',
    'text/plain','text/markdown','text/csv',
]

_LOG_FORMAT = os.environ.get('LOG_FORMAT', 'text' if DEBUG else 'json').strip().lower()
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'filters': {
        'request_id': {'()': 'backend.middleware.RequestIDFilter'},
    },
    'formatters': {
        'json': {'()': 'backend.middleware.JsonLogFormatter'},
        'text': {
            'format': '%(asctime)s %(levelname)s [%(request_id)s] %(name)s: %(message)s',
        },
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'filters': ['request_id'],
            'formatter': 'json' if _LOG_FORMAT == 'json' else 'text',
        },
    },
    'root': {
        'handlers': ['console'],
        'level': os.environ.get('LOG_LEVEL', 'INFO'),
    },
    'loggers': {
        'django.security': {'handlers': ['console'], 'level': 'WARNING', 'propagate': False},
        'backend.request': {'handlers': ['console'], 'level': 'INFO', 'propagate': False},
        'apps': {'handlers': ['console'], 'level': 'INFO', 'propagate': False},
    },
}

# Опциональный Sentry APM (подключается автоматически при задании SENTRY_DSN, без PII учеников)
SENTRY_DSN = os.environ.get('SENTRY_DSN', '').strip()
if SENTRY_DSN:
    try:
        import sentry_sdk
        from sentry_sdk.integrations.django import DjangoIntegration
        sentry_sdk.init(
            dsn=SENTRY_DSN,
            integrations=[DjangoIntegration()],
            traces_sample_rate=float(os.environ.get('SENTRY_TRACES_SAMPLE_RATE', '0.1')),
            send_default_pii=False,
            release=f'eduplatform@{APP_VERSION}',
        )
    except ImportError:
        import logging as _logging
        _logging.getLogger('backend').warning('SENTRY_DSN is set, but sentry-sdk is not installed.')

# Piston / Judge0 — внешний раннер (только при наличии своего self-hosted инстанса).
# ВАЖНО: публичный https://emkc.org/api/v2/piston/execute с 15.02.2026 закрыт (whitelist-only, HTTP 401).
# Поэтому по умолчанию используется встроенный изолированный раннер контейнера (Python -I / Node + AST + rlimit + очищенный env,
# запуск разрешён только авторизованным пользователям с троттлингом).
# Если поднят собственный self-hosted Piston: задай PISTON_URL=http://piston:2000/api/v2/piston/execute и CODE_USE_PISTON_ONLY=True.
PISTON_URL = os.environ.get('PISTON_URL', '').strip()
PISTON_DAILY_LIMIT = int(os.environ.get('PISTON_DAILY_LIMIT', '500'))
PISTON_TIMEOUT = 6
_has_custom_piston = bool(PISTON_URL and 'emkc.org' not in PISTON_URL.lower())
_piston_env = os.environ.get('CODE_USE_PISTON_ONLY')
CODE_USE_PISTON_ONLY = (_piston_env == 'True' and _has_custom_piston)
if not _piston_env:
    import sys as _sys
    print('[settings] CODE_USE_PISTON_ONLY не задан явно — выбран изолированный локальный раннер.', file=_sys.stderr)
elif _piston_env == 'True' and not _has_custom_piston:
    import sys as _sys
    print('[settings] ВНИМАНИЕ: публичный Piston (emkc.org) отключён (HTTP 401 whitelist-only) — переключено на изолированный локальный раннер.', file=_sys.stderr)
# Для Docker-изоляции каждого прогона (будущее): CODE_USE_DOCKER=True + DOCKER_IMAGE=python:3.11-slim
CODE_USE_DOCKER = os.environ.get('CODE_USE_DOCKER', 'False') == 'True'
# Установка pip-пакетов в рантайме выключена по умолчанию (защита от DoS диска/сети)
CODE_ALLOW_PIP_INSTALL = os.environ.get('CODE_ALLOW_PIP_INSTALL', 'False') == 'True'

# Внешний генератор вопросов (/api/tests/generate/): ключ задаётся через GEMINI_API_KEY.
# Ключ взять: https://aistudio.google.com/apikey (бесплатный тариф).
# Без ключа generate честно падает на офлайн-генератор и отвечает source='offline'.
GEMINI_API_KEY = os.environ.get('GEMINI_API_KEY', '')
GEMINI_MODEL = os.environ.get('GEMINI_MODEL', 'gemini-2.5-flash')

# === Почта (HTTPS API для Render Free где закрыт SMTP 25/465/587, SMTP для VPS, console в DEBUG) ===
EMAIL_WEBHOOK_URL = os.environ.get('EMAIL_WEBHOOK_URL', '').strip()
EMAIL_WEBHOOK_SECRET = os.environ.get('EMAIL_WEBHOOK_SECRET', '').strip()
EMAIL_FROM_NAME = os.environ.get('EMAIL_FROM_NAME', 'EduPlatform').strip()
RESEND_API_KEY = os.environ.get('RESEND_API_KEY', '').strip()
BREVO_API_KEY = os.environ.get('BREVO_API_KEY', '').strip()
EMAIL_HOST = os.environ.get('EMAIL_HOST', '').strip()
EMAIL_PORT = int(os.environ.get('EMAIL_PORT', '587'))
EMAIL_USE_TLS = os.environ.get('EMAIL_USE_TLS', 'True').strip().lower() in ('1', 'true', 'yes')
EMAIL_USE_SSL = os.environ.get('EMAIL_USE_SSL', 'False').strip().lower() in ('1', 'true', 'yes')
EMAIL_HOST_USER = os.environ.get('EMAIL_HOST_USER', '').strip()
EMAIL_HOST_PASSWORD = os.environ.get('EMAIL_HOST_PASSWORD', '').strip()
DEFAULT_FROM_EMAIL = os.environ.get('DEFAULT_FROM_EMAIL', EMAIL_HOST_USER or 'noreply@eduplatform.kg').strip()
EMAIL_TIMEOUT = int(os.environ.get('EMAIL_TIMEOUT', '15'))
if EMAIL_WEBHOOK_URL and EMAIL_WEBHOOK_SECRET:
    EMAIL_BACKEND = 'apps.common.email_backends.WebhookEmailBackend'
elif RESEND_API_KEY:
    EMAIL_BACKEND = 'apps.common.email_backends.ResendEmailBackend'
elif BREVO_API_KEY:
    EMAIL_BACKEND = 'apps.common.email_backends.BrevoEmailBackend'
elif EMAIL_HOST:
    EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
elif DEBUG:
    EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'
else:
    EMAIL_BACKEND = os.environ.get('EMAIL_BACKEND', 'django.core.mail.backends.console.EmailBackend')

# === Бесплатные уведомления родителям (Telegram Bot API) и ASR (Groq) ===
TELEGRAM_BOT_TOKEN = os.environ.get('TELEGRAM_BOT_TOKEN', '').strip()
GROQ_API_KEY = os.environ.get('GROQ_API_KEY', '').strip()

# Bootstrap первого админа на прод-базе: пока env BOOTSTRAP_ADMIN_KEY пуст — эндпоинт мёртв (403).
# Задать ключ → POST /api/auth/bootstrap-admin/ {key, username, password?} → повысить/создать админа
# → УДАЛИТЬ переменную из env, чтобы эндпоинт навсегда отключился.
BOOTSTRAP_ADMIN_KEY = os.environ.get('BOOTSTRAP_ADMIN_KEY', '')
