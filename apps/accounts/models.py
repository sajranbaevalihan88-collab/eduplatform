import hashlib
import hmac
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class User(AbstractUser):
    ROLE_CHOICES = [
        ('teacher', 'Учитель'),
        ('student', 'Ученик'),
        ('admin', 'Админ'),
        ('parent', 'Родитель'),
    ]
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='student')
    avatar = models.ImageField(upload_to='avatars/', null=True, blank=True)
    banner = models.ImageField(upload_to='banners/', null=True, blank=True)
    banner_preset = models.CharField(max_length=40, blank=True, default='aurora')
    banner_position = models.IntegerField(default=50)
    bio = models.TextField(blank=True)
    grade = models.CharField(max_length=16, blank=True, default='')
    school_name = models.CharField(max_length=160, blank=True, default='')
    region = models.CharField(max_length=80, blank=True, default='')
    telegram_chat_id = models.CharField(max_length=64, blank=True, default='')
    # момент последней смены пароля: JWT, выпущенный РАНЬШЕ, считается недействительным
    # (украденный access умирает при первой же проверке, а не через 30 минут)
    password_changed_at = models.DateTimeField(null=True, blank=True, db_index=True)

    def set_password_with_stamp(self, raw_password):
        self.set_password(raw_password)
        self.password_changed_at = timezone.now()

    def __str__(self):
        return f"{self.username} ({self.get_role_display()})"


class EmailAuthCode(models.Model):
    """Одноразовый 6-значный код на почту для мгновенного входа или сброса пароля.
    В БД хранится только HMAC-SHA256 хэш (никогда открытый код), TTL 10 минут, макс. 5 попыток."""
    PURPOSE_CHOICES = [
        ('login', 'Вход по коду'),
        ('reset', 'Сброс пароля'),
    ]
    MAX_ATTEMPTS = 5
    TTL_MINUTES = 10

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='email_auth_codes')
    email = models.EmailField(db_index=True)
    code_hash = models.CharField(max_length=128)
    purpose = models.CharField(max_length=16, choices=PURPOSE_CHOICES, default='reset')
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(db_index=True)
    attempts = models.PositiveSmallIntegerField(default=0)
    used_at = models.DateTimeField(null=True, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['email', 'used_at', '-created_at'], name='email_code_lookup_idx'),
        ]

    @staticmethod
    def default_expiry():
        return timezone.now() + timedelta(minutes=EmailAuthCode.TTL_MINUTES)

    @staticmethod
    def hash_code(email: str, code: str) -> str:
        norm_email = (email or '').strip().lower()
        norm_code = (code or '').strip()
        msg = f'eduplatform-email-code:v1:{norm_email}:{norm_code}'.encode('utf-8')
        key = str(settings.SECRET_KEY).encode('utf-8')
        return hmac.new(key, msg, hashlib.sha256).hexdigest()

    def verify_code(self, code: str) -> bool:
        expected = self.hash_code(self.email, code)
        return hmac.compare_digest(self.code_hash, expected)

    def __str__(self):
        return f"EmailAuthCode({self.email}, {self.purpose}, used={bool(self.used_at)})"


class ParentLink(models.Model):
    """Связка «родитель — ребёнок»: создаёт и управляет только админ.
    Родитель видит дневник/успеваемость только тех детей, что здесь привязаны."""
    parent = models.ForeignKey(User, on_delete=models.CASCADE, related_name='parent_links')
    student = models.ForeignKey(User, on_delete=models.CASCADE, related_name='child_links')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [['parent', 'student']]

    def __str__(self):
        return f"{self.parent.username} -> {self.student.username}"
