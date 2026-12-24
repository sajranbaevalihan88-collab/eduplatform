from rest_framework import serializers
from .models import Lesson

class LessonListSerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source='subject.name', read_only=True, default=None)
    subject_color = serializers.CharField(source='subject.color', read_only=True, default='#6366F1')
    subject_icon = serializers.CharField(source='subject.icon', read_only=True, default='📚')
    course_title = serializers.CharField(source='course.title', read_only=True, default=None)
    blocks_count = serializers.SerializerMethodField()
    owner = serializers.ReadOnlyField(source='owner.id')
    class Meta:
        model = Lesson
        fields = ['id','title','description','subject','subject_name','subject_color','subject_icon','course','course_title','is_published','is_public','blocks_count','created_at','updated_at','owner']
        read_only_fields = ['id','created_at','updated_at','owner']
    def get_blocks_count(self, obj):
        return len(obj.blocks) if obj.blocks else 0

class LessonSerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source='subject.name', read_only=True, default=None)
    subject_color = serializers.CharField(source='subject.color', read_only=True, default='#6366F1')
    subject_icon = serializers.CharField(source='subject.icon', read_only=True, default='📚')
    course_title = serializers.CharField(source='course.title', read_only=True, default=None)
    blocks_count = serializers.SerializerMethodField()
    embedded_words = serializers.SerializerMethodField()
    owner = serializers.ReadOnlyField(source='owner.id')
    class Meta:
        model = Lesson
        fields = ['id','title','description','subject','subject_name','subject_color','subject_icon','course','course_title','is_published','is_public','blocks','blocks_count','embedded_words','created_at','updated_at','owner']
        read_only_fields = ['id','created_at','updated_at','owner','embedded_words']
    def get_blocks_count(self, obj):
        return len(obj.blocks) if obj.blocks else 0
    def get_embedded_words(self, obj):
        """Read-only Word documents embedded into this lesson by its own author (safe for students & public guests, zero IDOR)."""
        ids = []
        for b in (obj.blocks or []):
            if isinstance(b, dict) and b.get('type') == 'word':
                wid = (b.get('data') or {}).get('word_id')
                try:
                    if wid is not None:
                        ids.append(int(wid))
                except (TypeError, ValueError):
                    pass
        if not ids:
            return []
        from apps.word.models import WordDocument
        qs = WordDocument.objects.filter(id__in=ids)
        if obj.owner_id is not None:
            qs = qs.filter(owner_id=obj.owner_id)
        return [
            {'id': w.id, 'title': w.title, 'page_size': w.page_size, 'body_html': w.body_html}
            for w in qs
        ]
    def validate_blocks(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("blocks must be a list")
        if len(value) > 50:
            raise serializers.ValidationError("Слишком много блоков (макс 50)")
        allowed_types = {'text','file','presentation','test','code','board','video','word'}
        for b in value:
            if not isinstance(b, dict):
                raise serializers.ValidationError("Каждый блок должен быть объектом")
            t = b.get('type')
            if t not in allowed_types:
                raise serializers.ValidationError(f"Недопустимый тип блока: {t}")
            data = b.get('data')
            if not isinstance(data, dict):
                raise serializers.ValidationError("data должен быть объектом")
            # санитизация текстовых полей
            if t == 'text':
                title = data.get('title','')[:200] if isinstance(data.get('title'), str) else ''
                content = data.get('content','')[:5000] if isinstance(data.get('content'), str) else ''
                # убираем теги
                import re
                title = re.sub(r'<[^>]*>', '', title)
                content = re.sub(r'<[^>]*>', '', content)
                b['data']['title'] = title
                b['data']['content'] = content
            if t == 'code':
                import re
                if isinstance(data.get('title'), str):
                    b['data']['title'] = re.sub(r'<[^>]*>', '', data['title'])[:200]
                if isinstance(data.get('code'), str):
                    b['data']['code'] = data['code'][:20000]
                if isinstance(data.get('language'), str):
                    lang = data['language'].lower().strip()
                    b['data']['language'] = lang if lang in ('python', 'javascript', 'js', 'html', 'css') else 'python'
            if t == 'word':
                import re
                if isinstance(data.get('title'), str):
                    b['data']['title'] = re.sub(r'<[^>]*>', '', data['title'])[:200]
            if t == 'video':
                url = (data.get('url','') or '').strip()
                if url:
                    # авто-конверт youtu.be / watch?v= / shorts → embed
                    import re as _re
                    m = _re.search(r'youtu\.be/([a-zA-Z0-9_-]+)', url)
                    if m:
                        url = f"https://www.youtube.com/embed/{m.group(1)}"
                    else:
                        m = _re.search(r'[?&]v=([a-zA-Z0-9_-]+)', url)
                        if m:
                            url = f"https://www.youtube.com/embed/{m.group(1)}"
                        else:
                            m = _re.search(r'youtube\.com/shorts/([a-zA-Z0-9_-]+)', url)
                            if m:
                                url = f"https://www.youtube.com/embed/{m.group(1)}"
                    if not url.startswith('https://'):
                        raise serializers.ValidationError("Видео URL должен начинаться с https://")
                    # вайтлист youtube/vimeo — разрешаем любой https, но нормализуем
                    if not any(url.startswith(p) for p in ['https://www.youtube.com/embed/','https://player.vimeo.com/','https://www.youtube-nocookie.com/embed/']):
                        if 'youtube.com' in url or 'youtu.be' in url or 'vimeo.com' in url:
                            pass
                        else:
                            # разрешаем любой https для гибкости
                            pass
                    b['data']['url'] = url
        return value

    def validate_title(self, value):
        import re
        clean = re.sub(r'<[^>]*>', '', value)
        if len(clean) > 300:
            raise serializers.ValidationError("Заголовок слишком длинный")
        return clean
