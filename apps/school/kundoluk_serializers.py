"""Сериализаторы модуля Э-Күндөлүк (apps.school)."""
from django.utils import timezone
from rest_framework import serializers
from .models import (
    AcademicYear,
    QuarterPeriod,
    JournalLesson,
    JournalEntry,
    QuarterGrade,
    ClassroomSubgroup,
    StudentCharacterization,
    Textbook,
    SchoolNotice,
    WORK_TYPE_WEIGHTS,
)


class QuarterPeriodSerializer(serializers.ModelSerializer):
    class Meta:
        model = QuarterPeriod
        fields = [
            'id', 'academic_year', 'number', 'title_ru', 'title_kg',
            'start_date', 'end_date', 'grading_open_from', 'grading_open_until',
            'is_locked', 'min_grades_required',
        ]


class AcademicYearSerializer(serializers.ModelSerializer):
    quarters = QuarterPeriodSerializer(many=True, read_only=True)

    class Meta:
        model = AcademicYear
        fields = ['id', 'name', 'start_date', 'end_date', 'is_current', 'quarters']


class JournalLessonSerializer(serializers.ModelSerializer):
    subject_name = serializers.SerializerMethodField()
    classroom_title = serializers.CharField(source='classroom.title', read_only=True, default='')
    teacher_name = serializers.SerializerMethodField()
    curriculum_topic_title = serializers.CharField(source='curriculum_topic.title', read_only=True, default='')
    linked_lesson_title = serializers.CharField(source='linked_lesson.title', read_only=True, default='')
    linked_test_title = serializers.CharField(source='linked_test.title', read_only=True, default='')

    class Meta:
        model = JournalLesson
        fields = [
            'id', 'classroom', 'classroom_title', 'subject', 'subject_name',
            'teacher', 'teacher_name', 'date', 'lesson_num', 'slot_time', 'room',
            'academic_year', 'quarter', 'topic', 'curriculum_topic', 'curriculum_topic_title',
            'homework', 'homework_due', 'linked_lesson', 'linked_lesson_title',
            'linked_test', 'linked_test_title', 'work_type', 'weight',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_subject_name(self, obj):
        if obj.subject_id and obj.subject:
            return obj.subject.name
        if obj.classroom_id and obj.classroom and obj.classroom.subject_id:
            return obj.classroom.subject.name
        return ''

    def get_teacher_name(self, obj):
        u = obj.teacher
        if not u:
            return ''
        return f'{u.first_name} {u.last_name}'.strip() or u.username

    def validate_work_type(self, value):
        return value if value in WORK_TYPE_WEIGHTS else 'regular'


class JournalEntrySerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source='student.username', read_only=True, default='')
    student_name = serializers.SerializerMethodField()

    class Meta:
        model = JournalEntry
        fields = [
            'id', 'lesson', 'student', 'student_username', 'student_name',
            'grade', 'grade2', 'work_type', 'weight', 'attendance', 'comment',
            'updated_by', 'updated_at',
        ]
        read_only_fields = ['id', 'updated_by', 'updated_at']

    def get_student_name(self, obj):
        u = obj.student
        if not u:
            return ''
        return f'{u.first_name} {u.last_name}'.strip() or u.username


class QuarterGradeSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source='student.username', read_only=True, default='')
    student_name = serializers.SerializerMethodField()
    subject_name = serializers.SerializerMethodField()

    class Meta:
        model = QuarterGrade
        fields = [
            'id', 'classroom', 'subject', 'subject_key', 'subject_name',
            'student', 'student_username', 'student_name',
            'academic_year', 'period', 'grade', 'special_code',
            'weighted_avg', 'grades_count', 'is_vacant_override', 'comment',
            'updated_by', 'updated_at',
        ]
        read_only_fields = ['id', 'subject_key', 'updated_by', 'updated_at']

    def get_student_name(self, obj):
        u = obj.student
        if not u:
            return ''
        return f'{u.first_name} {u.last_name}'.strip() or u.username

    def get_subject_name(self, obj):
        if obj.subject_id and obj.subject:
            return obj.subject.name
        if obj.classroom_id and obj.classroom and obj.classroom.subject_id:
            return obj.classroom.subject.name
        return ''


class ClassroomSubgroupSerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source='subject.name', read_only=True, default='')
    teacher_name = serializers.SerializerMethodField()
    student_ids = serializers.PrimaryKeyRelatedField(source='students', many=True, read_only=True)
    students_info = serializers.SerializerMethodField()

    class Meta:
        model = ClassroomSubgroup
        fields = [
            'id', 'classroom', 'subject', 'subject_name', 'name',
            'teacher', 'teacher_name', 'student_ids', 'students_info', 'created_at',
        ]
        read_only_fields = ['id', 'created_at']

    def get_teacher_name(self, obj):
        u = obj.teacher
        if not u:
            return ''
        return f'{u.first_name} {u.last_name}'.strip() or u.username

    def get_students_info(self, obj):
        return [
            {
                'id': s.id,
                'username': s.username,
                'full_name': f'{s.first_name} {s.last_name}'.strip() or s.username,
            }
            for s in obj.students.all()
        ]


class StudentCharacterizationSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source='student.username', read_only=True, default='')
    student_name = serializers.SerializerMethodField()
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = StudentCharacterization
        fields = [
            'id', 'student', 'student_username', 'student_name',
            'classroom', 'academic_year', 'text',
            'created_by', 'author_name', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_by', 'created_at', 'updated_at']

    def get_student_name(self, obj):
        u = obj.student
        if not u:
            return ''
        return f'{u.first_name} {u.last_name}'.strip() or u.username

    def get_author_name(self, obj):
        u = obj.created_by
        if not u:
            return ''
        return f'{u.first_name} {u.last_name}'.strip() or u.username


class TextbookSerializer(serializers.ModelSerializer):
    subject_display = serializers.SerializerMethodField()

    class Meta:
        model = Textbook
        fields = [
            'id', 'title', 'subject', 'subject_name', 'subject_display',
            'edu_domain_ru', 'edu_domain_kg', 'grade', 'language',
            'author', 'publisher', 'year', 'url', 'is_12_year', 'is_core',
            'created_by', 'created_at',
        ]
        read_only_fields = ['id', 'created_by', 'created_at']

    def get_subject_display(self, obj):
        return (obj.subject.name if obj.subject_id and obj.subject else '') or obj.subject_name


class SchoolNoticeSerializer(serializers.ModelSerializer):
    classroom_title = serializers.CharField(source='classroom.title', read_only=True, default='')
    author_name = serializers.SerializerMethodField()
    is_expired = serializers.SerializerMethodField()

    class Meta:
        model = SchoolNotice
        fields = [
            'id', 'title', 'body', 'notice_type', 'target_scope',
            'classroom', 'classroom_title', 'valid_until', 'is_expired',
            'created_by', 'author_name', 'created_at',
        ]
        read_only_fields = ['id', 'created_by', 'created_at']

    def get_author_name(self, obj):
        u = obj.created_by
        if not u:
            return ''
        return f'{u.first_name} {u.last_name}'.strip() or u.username

    def get_is_expired(self, obj):
        if not obj.valid_until:
            return False
        return obj.valid_until < timezone.localdate()
