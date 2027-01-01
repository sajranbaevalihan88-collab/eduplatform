from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.accounts.views import (
    PasswordStampTokenRefreshView,
    RegisterView,
    ThrottledTokenObtainPairView,
    bootstrap_admin_view,
    change_password_view,
    create_assistant_view,
    delete_user_view,
    email_code_request_view,
    email_code_verify_view,
    list_children_view,
    list_users,
    login_view,
    logout_view,
    me_view,
    parents_create_view,
    parents_link_view,
    parents_list_view,
    set_user_password_view,
)
from apps.accounts.admin_api import (
    student_parent_code_view, parent_link_by_code_view, parent_unlink_child_view, child_overview_view,
    admin_overview_view, admin_users_list_view, admin_user_create_view, admin_user_update_view,
    admin_moderation_list_view, admin_moderation_action_view, admin_audit_list_view,
)
from rest_framework_simplejwt.views import TokenVerifyView
from apps.catalog.views import SubjectViewSet, CourseViewSet
from apps.content.views import UploadedFileViewSet, PresentationViewSet, SlideViewSet
from apps.assessments.views import TestViewSet, AttemptViewSet, WordGenView
from apps.assessments.live_quiz import LiveQuizCreateView, LiveQuizCheckView
from apps.assessments.live_mafia import MafiaCreateView, MafiaCheckView
from apps.lessons.views import LessonViewSet
from apps.code.views import CodeTaskViewSet, CodeSubmissionViewSet, SharedCodeView
from apps.board.views import BoardViewSet
from apps.classroom.views import ClassroomViewSet, AssignmentViewSet, SubmissionViewSet, AnnouncementViewSet, AnnouncementCommentViewSet
from apps.notes.views import NoteViewSet
from apps.word.views import WordDocumentViewSet
from apps.school.views import TopicViewSet, TeacherAIAssistantView
from apps.school.kundoluk_views import KundolukViewSet
from apps.messages.views import MessageViewSet
from apps.portfolio.views import PortfolioView, PortfolioStudentsView, AchievementCreateView, AchievementDeleteView, AchievementFileView

router = DefaultRouter()
router.register(r'subjects', SubjectViewSet)
router.register(r'courses', CourseViewSet)
router.register(r'files', UploadedFileViewSet)
router.register(r'presentations', PresentationViewSet)
router.register(r'slides', SlideViewSet)
router.register(r'tests', TestViewSet)
router.register(r'attempts', AttemptViewSet)
router.register(r'lessons', LessonViewSet)
router.register(r'code-tasks', CodeTaskViewSet)
router.register(r'code-submissions', CodeSubmissionViewSet)
router.register(r'boards', BoardViewSet)
router.register(r'classrooms', ClassroomViewSet, basename='classroom')
router.register(r'assignments', AssignmentViewSet, basename='assignment')
router.register(r'submissions', SubmissionViewSet, basename='submission')
router.register(r'announcements', AnnouncementViewSet, basename='announcement')
router.register(r'announcement-comments', AnnouncementCommentViewSet, basename='announcement-comment')
router.register(r'notes', NoteViewSet)
router.register(r'word-docs', WordDocumentViewSet)
router.register(r'topics', TopicViewSet, basename='topic')
router.register(r'messages', MessageViewSet, basename='message')
router.register(r'kundoluk', KundolukViewSet, basename='kundoluk')

urlpatterns = [
    path('auth/register/', RegisterView.as_view(), name='register'),
    path('auth/login/', login_view, name='login'),  # теперь возвращает JWT (access+refresh), оставлен для совместимости
    path('auth/logout/', logout_view, name='logout'),
    path('auth/me/', me_view, name='me'),
    path('auth/change-password/', change_password_view, name='change-password'),
    path('auth/email-code/request/', email_code_request_view, name='email-code-request'),
    path('auth/email-code/verify/', email_code_verify_view, name='email-code-verify'),
    path('auth/users/', list_users, name='users'),
    path('auth/create-assistant/', create_assistant_view, name='create-assistant'),
    path('auth/delete-user/', delete_user_view, name='delete-user'),
    path('auth/set-user-password/', set_user_password_view, name='set-user-password'),
    path('auth/children/', list_children_view, name='children'),
    path('auth/children/link-by-code/', parent_link_by_code_view, name='children-link-by-code'),
    path('auth/children/unlink/', parent_unlink_child_view, name='children-unlink'),
    path('auth/children/<str:username>/overview/', child_overview_view, name='child-overview'),
    path('auth/parent-code/', student_parent_code_view, name='student-parent-code'),
    path('auth/parents/', parents_list_view, name='parents'),
    path('auth/parents/create/', parents_create_view, name='parents-create'),
    path('auth/parents/link/', parents_link_view, name='parents-link'),
    path('admin/overview/', admin_overview_view, name='admin-overview'),
    path('admin/users/', admin_users_list_view, name='admin-users'),
    path('admin/users/create/', admin_user_create_view, name='admin-user-create'),
    path('admin/users/<int:user_id>/', admin_user_update_view, name='admin-user-update'),
    path('admin/moderation/', admin_moderation_list_view, name='admin-moderation'),
    path('admin/moderation/action/', admin_moderation_action_view, name='admin-moderation-action'),
    path('admin/audit/', admin_audit_list_view, name='admin-audit'),
    path('portfolio/', PortfolioView.as_view(), name='portfolio'),
    path('portfolio/students/', PortfolioStudentsView.as_view(), name='portfolio-students'),
    path('portfolio/achievements/', AchievementCreateView.as_view(), name='achievement-create'),
    path('portfolio/achievements/<int:pk>/', AchievementDeleteView.as_view(), name='achievement-delete'),
    path('portfolio/achievements/<int:pk>/file/', AchievementFileView.as_view(), name='achievement-file'),
    path('auth/bootstrap-admin/', bootstrap_admin_view, name='bootstrap-admin'),
    path('auth/jwt/create/', ThrottledTokenObtainPairView.as_view(), name='jwt-create'),
    path('auth/jwt/refresh/', PasswordStampTokenRefreshView.as_view(), name='jwt-refresh'),
    path('auth/jwt/verify/', TokenVerifyView.as_view(), name='jwt-verify'),
    path('shared/', SharedCodeView.as_view(), name='shared-create'),
    path('shared/<str:token>/', SharedCodeView.as_view(), name='shared-detail'),
    path('ai/words/', WordGenView.as_view(), name='ai-words'),
    path('ai/teacher-assistant/', TeacherAIAssistantView.as_view(), name='ai-teacher-assistant'),
    path('live-quiz/create/', LiveQuizCreateView.as_view(), name='live-quiz-create'),
    path('live-quiz/check/<str:pin>/', LiveQuizCheckView.as_view(), name='live-quiz-check'),
    path('live-mafia/create/', MafiaCreateView.as_view(), name='live-mafia-create'),
    path('live-mafia/check/<str:pin>/', MafiaCheckView.as_view(), name='live-mafia-check'),
    path('lingua/', include('apps.lingua.urls')),
    path('duo/', include('apps.duolingo.urls')),
    path('', include(router.urls)),
]
