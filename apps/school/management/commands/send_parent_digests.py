"""Бесплатные ($0) еженедельные сводки Э-Күндөлүк для привязанных родителей.

Использование:
    python manage.py send_parent_digests --dry-run
    python manage.py send_parent_digests --days 7
    python manage.py send_parent_digests --parent parent_nick --dry-run

Каналы доставки ($0):
  1. Telegram Bot API (если заданы TELEGRAM_BOT_TOKEN и parent.telegram_chat_id)
  2. Email родителя (через настроенный Django EMAIL_BACKEND)
"""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from collections import defaultdict
from datetime import date, timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.core.management.base import BaseCommand
from django.db.models import Q
from django.utils import timezone
from django.utils.html import escape as html_escape

from apps.accounts.models import ParentLink
from apps.classroom.models import Enrollment
from apps.school.models import Attendance, HomeworkCheck, JournalEntry, JournalLesson


def _full_name(user) -> str:
    return f'{user.first_name} {user.last_name}'.strip() or user.username


def collect_child_weekly_stats(student, since_date: date, until_date: date) -> dict:
    """Собирает недельную сводку по Э-Күндөлүк для одного ученика."""
    enrolls = list(
        Enrollment.objects.filter(student=student)
        .filter(Q(classroom__is_paid=False) | Q(access_granted=True))
        .values_list('classroom_id', flat=True)
    )
    if not enrolls:
        return {
            'student_name': _full_name(student),
            'username': student.username,
            'grade': getattr(student, 'grade', '') or '',
            'school_name': getattr(student, 'school_name', '') or '',
            'avg_grade': None,
            'grades_count': 0,
            'twos_count': 0,
            'twos_subjects': [],
            'absences_nb': 0,
            'hw_done': 0,
            'hw_total': 0,
        }

    entries = list(
        JournalEntry.objects.filter(
            student=student,
            lesson__classroom_id__in=enrolls,
            lesson__date__gte=since_date,
            lesson__date__lte=until_date,
        ).select_related('lesson', 'lesson__subject', 'lesson__classroom', 'lesson__classroom__subject')
    )

    weighted_sum = 0.0
    weight_total = 0.0
    grades_count = 0
    twos_count = 0
    twos_subjects: set[str] = set()
    absences_nb = 0
    seen_att_slots: set[tuple[int, date, int]] = set()

    for entry in entries:
        lesson = entry.lesson
        subj_name = (
            lesson.subject.name
            if lesson.subject_id
            else (lesson.classroom.subject.name if lesson.classroom.subject_id else lesson.classroom.title)
        )
        weight = float(entry.weight or lesson.weight or 1.0)
        if weight <= 0:
            weight = 1.0

        for g in (entry.grade, entry.grade2):
            if g is not None:
                grades_count += 1
                weighted_sum += float(g) * weight
                weight_total += weight
                if g == 2:
                    twos_count += 1
                    twos_subjects.add(subj_name)

        if entry.attendance == 'absent':
            absences_nb += 1
            seen_att_slots.add((lesson.classroom_id, lesson.date, max(0, min(9, lesson.lesson_num or 1))))

    # Учитываем также самостоятельные записи Attendance (не дублируя синхронизированные из журнала)
    att_rows = Attendance.objects.filter(
        student=student,
        classroom_id__in=enrolls,
        date__gte=since_date,
        date__lte=until_date,
        status='absent',
    ).values_list('classroom_id', 'date', 'lesson_num')
    for cid, d, lnum in att_rows:
        if (cid, d, lnum) not in seen_att_slots:
            absences_nb += 1

    hw_lesson_ids = list(
        JournalLesson.objects.filter(
            classroom_id__in=enrolls,
            date__gte=since_date,
            date__lte=until_date,
        )
        .exclude(homework='')
        .values_list('id', flat=True)
    )
    hw_total = len(hw_lesson_ids)
    hw_done = (
        HomeworkCheck.objects.filter(student=student, lesson_id__in=hw_lesson_ids, is_done=True).count()
        if hw_lesson_ids
        else 0
    )

    avg_grade = round(weighted_sum / weight_total, 2) if weight_total > 0 else None
    return {
        'student_name': _full_name(student),
        'username': student.username,
        'grade': getattr(student, 'grade', '') or '',
        'school_name': getattr(student, 'school_name', '') or '',
        'avg_grade': avg_grade,
        'grades_count': grades_count,
        'twos_count': twos_count,
        'twos_subjects': sorted(twos_subjects),
        'absences_nb': absences_nb,
        'hw_done': hw_done,
        'hw_total': hw_total,
    }


def format_parent_digest(parent, children_stats: list[dict], since_date: date, until_date: date) -> tuple[str, str]:
    """Возвращает (plain_text, html_text) недельной сводки на RU/KG."""
    period_str = f"{since_date.strftime('%d.%m')}–{until_date.strftime('%d.%m.%Y')}"
    parent_name = _full_name(parent)
    lines = [
        f"📚 Э-Күндөлүк — Еженедельная сводка / Жумалык жыйынтык ({period_str})",
        f"Здравствуйте, {parent_name}! / Саламатсызбы, {parent_name}!",
        "",
    ]
    html_blocks = []

    for st in children_stats:
        meta_parts = [p for p in (st['grade'], st['school_name']) if p]
        meta = f" ({', '.join(meta_parts)})" if meta_parts else ''
        avg_str = f"{st['avg_grade']:.2f} (оценок / баа: {st['grades_count']})" if st['avg_grade'] is not None else 'нет оценок / баа жок'
        twos_str = str(st['twos_count'])
        if st['twos_count'] > 0 and st['twos_subjects']:
            twos_str += f" ⚠️ ({', '.join(st['twos_subjects'])})"
        hw_str = f"{st['hw_done']} / {st['hw_total']}" if st['hw_total'] > 0 else '0 / 0'

        lines.extend([
            f"👤 {st['student_name']}{meta}",
            f"  • Средний балл / Орточо баа: {avg_str}",
            f"  • Двойки (2) / Экилер: {twos_str}",
            f"  • Пропуски (НБ / Кж): {st['absences_nb']}",
            f"  • Выполнено ДЗ / Аткарылган ҮТ: {hw_str}",
            "",
        ])

        html_blocks.append(
            '<div style="margin:12px 0;padding:14px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;">'
            f'<div style="font-weight:700;font-size:15px;color:#0f172a;margin-bottom:6px;">'
            f'👤 {html_escape(st["student_name"])}{html_escape(meta)}</div>'
            '<ul style="margin:0;padding-left:18px;font-size:13px;color:#334155;line-height:1.6;">'
            f'<li>Средний балл / Орточо баа: <b>{html_escape(avg_str)}</b></li>'
            f'<li>Двойки (2) / Экилер: <b>{html_escape(twos_str)}</b></li>'
            f'<li>Пропуски (НБ / Кж): <b>{st["absences_nb"]}</b></li>'
            f'<li>Выполнено ДЗ / Аткарылган ҮТ: <b>{html_escape(hw_str)}</b></li>'
            '</ul></div>'
        )

    lines.append("— EduPlatform · Э-Күндөлүк")
    plain = '\n'.join(lines)
    html = (
        '<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;'
        'max-width:560px;margin:0 auto;padding:20px;background:#f1f5f9;">'
        '<div style="background:#ffffff;border-radius:16px;padding:24px;border:1px solid #e2e8f0;">'
        '<div style="font-size:12px;font-weight:700;color:#4f46e5;">EDUPLATFORM · Э-КҮНДӨЛҮК</div>'
        f'<h2 style="margin:6px 0 4px;font-size:18px;color:#0f172a;">Еженедельная сводка ({html_escape(period_str)})</h2>'
        f'<p style="margin:0 0 12px;font-size:13px;color:#64748b;">Жумалык жыйынтык · {html_escape(parent_name)}</p>'
        + ''.join(html_blocks)
        + '<p style="margin:14px 0 0;font-size:12px;color:#94a3b8;">Автоматическая сводка EduPlatform.</p>'
        '</div></div>'
    )
    return plain, html


def send_telegram_message(bot_token: str, chat_id: str, text: str) -> None:
    """Отправляет сообщение через Telegram Bot API ($0, стандартная библиотека)."""
    url = f'https://api.telegram.org/bot{bot_token}/sendMessage'
    payload = json.dumps({'chat_id': chat_id, 'text': text}).encode('utf-8')
    req = urllib.request.Request(
        url,
        data=payload,
        headers={'Content-Type': 'application/json'},
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        body = resp.read().decode('utf-8', errors='replace')
        data = json.loads(body) if body else {}
        if not data.get('ok'):
            raise RuntimeError(f'Telegram API error: {data}')


class Command(BaseCommand):
    help = 'Отправляет еженедельные сводки Э-Күндөлүк привязанным родителям в Telegram или на email ($0).'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Не отправлять реально, а вывести сформированные сводки в stdout.',
        )
        parser.add_argument(
            '--days',
            type=int,
            default=7,
            help='Период сводки в днях (по умолчанию 7).',
        )
        parser.add_argument(
            '--parent',
            type=str,
            default='',
            help='Отправить сводку только одному родителю (по username).',
        )

    def handle(self, *args, **options):
        dry_run = bool(options.get('dry_run'))
        days = max(1, min(90, int(options.get('days') or 7)))
        parent_filter = (options.get('parent') or '').strip()

        until_date = timezone.localdate()
        since_date = until_date - timedelta(days=days - 1)
        bot_token = (getattr(settings, 'TELEGRAM_BOT_TOKEN', '') or os.environ.get('TELEGRAM_BOT_TOKEN', '')).strip()

        links_qs = ParentLink.objects.select_related('parent', 'student').filter(
            parent__is_active=True,
            student__is_active=True,
        ).order_by('parent_id', 'student_id')
        if parent_filter:
            links_qs = links_qs.filter(parent__username__iexact=parent_filter)

        by_parent: dict[int, tuple] = {}
        children_by_parent: dict[int, list] = defaultdict(list)
        for link in links_qs:
            by_parent[link.parent_id] = link.parent
            children_by_parent[link.parent_id].append(link.student)

        sent = 0
        skipped = 0
        failed = 0

        for parent_id, parent in by_parent.items():
            kids = children_by_parent[parent_id]
            stats_list = [collect_child_weekly_stats(k, since_date, until_date) for k in kids]
            plain, html = format_parent_digest(parent, stats_list, since_date, until_date)

            tg_chat = (getattr(parent, 'telegram_chat_id', '') or '').strip()
            email = (parent.email or '').strip()

            use_tg = bool(bot_token and tg_chat)
            use_email = bool(email)

            if not use_tg and not use_email:
                skipped += 1
                self.stdout.write(
                    f"[SKIP] @{parent.username}: нет telegram_chat_id (или TELEGRAM_BOT_TOKEN) и нет email"
                )
                continue

            if dry_run:
                channel = f"telegram:{tg_chat}" if use_tg else f"email:{email}"
                self.stdout.write(f"[DRY-RUN] @{parent.username} -> {channel}\n{plain}\n{'=' * 48}")
                sent += 1
                continue

            delivered = False
            if use_tg:
                try:
                    send_telegram_message(bot_token, tg_chat, plain)
                    delivered = True
                    sent += 1
                    self.stdout.write(self.style.SUCCESS(f"[OK][telegram] @{parent.username} ({tg_chat})"))
                except (urllib.error.URLError, RuntimeError, OSError) as exc:
                    self.stderr.write(f"[WARN][telegram] @{parent.username}: {exc}")

            if not delivered and use_email:
                try:
                    send_mail(
                        subject=f"Э-Күндөлүк — Еженедельная сводка ({since_date.strftime('%d.%m')}–{until_date.strftime('%d.%m')})",
                        message=plain,
                        from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@eduplatform.kg'),
                        recipient_list=[email],
                        html_message=html,
                        fail_silently=False,
                    )
                    delivered = True
                    sent += 1
                    self.stdout.write(self.style.SUCCESS(f"[OK][email] @{parent.username} ({email})"))
                except Exception as exc:
                    self.stderr.write(f"[ERR][email] @{parent.username}: {exc}")

            if not delivered:
                failed += 1

        mode_label = 'DRY-RUN' if dry_run else 'LIVE'
        self.stdout.write(
            f"Parent digests [{mode_label}] period={since_date}..{until_date}: sent={sent}, skipped={skipped}, failed={failed}"
        )
