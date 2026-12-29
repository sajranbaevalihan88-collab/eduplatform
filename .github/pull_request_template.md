## Что изменено
-

## Чеклист проверки
- [ ] `ruff check apps/ backend/` — 0 ошибок
- [ ] `python manage.py check --deploy --fail-level WARNING` — 0 предупреждений
- [ ] `python manage.py makemigrations --check --dry-run` — нет забытых миграций
- [ ] Backend-тесты пройдены (включая новые регрессионные тесты)
- [ ] `cd frontend && npm run lint && npx tsc --noEmit && npm test -- --run && npm run build` — 0 ошибок
- [ ] Проверено на десктопе и мобильном экране (`360px`, 0px горизонтального скролла)
- [ ] Нет утечек секретов, временных логов или заглушек
