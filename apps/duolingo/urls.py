from django.urls import path
from . import views

urlpatterns = [
    path('profile/', views.profile_view),
    path('courses/', views.courses_list_view),
    path('courses/<slug:slug>/path/', views.course_path_view),
    path('courses/<slug:slug>/reset/', views.course_reset_view),
    path('courses/<slug:slug>/placement/', views.placement_view),
    path('courses/<slug:slug>/levels/<int:level_num>/', views.level_detail_view),
    path('courses/<slug:slug>/levels/<int:level_num>/submit/', views.level_submit_view),
    path('courses/<slug:slug>/questions/<int:question_id>/check/', views.level_check_question_view),
    path('tts/', views.tts_audio_view),
    path('asr/', views.asr_check_view),
    path('certificates/verify/<str:code>/', views.certificate_verify_view),
    path('studio/phrases/', views.studio_phrases_view),
    path('studio/upload/', views.studio_upload_view),
    path('studio/delete/<str:phrase_hash>/', views.studio_delete_view),
]
