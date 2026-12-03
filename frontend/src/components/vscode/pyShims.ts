// Браузерные Python-библиотеки для EduPlatform VS Code (работают внутри Pyodide WebAssembly):
// - tkinter (+ ttk, messagebox, simpledialog, colorchooser, font) — живое интерактивное GUI-окно + Canvas
// - turtle — классическая школьная черепашка с плавной анимацией на HTML5 Canvas
// - pygame — 2D-движок на HTML5 Canvas с клавиатурой, мышью и 60 FPS (авто-async для циклов)
// - matplotlib / PIL hooks — автоматический вывод графиков и изображений в панель Preview

export const TKINTER_SHIM_PY = String.raw`
import sys, types, math, re, js
from pyodide.ffi import create_proxy

# ─── Константы Tkinter ───────────────────────────────────────────────────────
TOP, BOTTOM, LEFT, RIGHT = 'top', 'bottom', 'left', 'right'
BOTH, X, Y, NONE = 'both', 'x', 'y', 'none'
N, S, E, W, NE, NW, SE, SW, CENTER = 'n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw', 'center'
END, INSERT, ACTIVE, DISABLED, NORMAL, HIDDEN = 'end', 'insert', 'active', 'disabled', 'normal', 'hidden'
HORIZONTAL, VERTICAL = 'horizontal', 'vertical'
WORD, CHAR = 'word', 'char'
FLAT, RAISED, SUNKEN, GROOVE, RIDGE, SOLID = 'flat', 'raised', 'sunken', 'groove', 'ridge', 'solid'
SINGLE, MULTIPLE, EXTENDED, BROWSE = 'single', 'multiple', 'extended', 'browse'
TRUE, FALSE, YES, NO, ON, OFF = True, False, True, False, True, False
ALL, FIRST, LAST, CURRENT, ANCHOR = 'all', 'first', 'last', 'current', 'anchor'
PIESLICE, CHORD, ARC = 'pieslice', 'chord', 'arc'
PROJECTING, BUTT, ROUND, BEVEL, MITER = 'projecting', 'butt', 'round', 'bevel', 'miter'
READONLY = 'readonly'

_PROXIES = []
_TIMERS = {}
_TIMER_SEQ = 0
_ACTIVE_ROOT = None

def _keep(fn):
    p = create_proxy(fn)
    _PROXIES.append(p)
    return p

def _parse_font(f):
    if not f:
        return {}
    if isinstance(f, _TkFont):
        f = f.actual_tuple()
    if isinstance(f, str):
        parts = f.split()
        res = {}
        if parts:
            res['fontFamily'] = parts[0]
        for p in parts[1:]:
            pl = p.lower()
            if pl.lstrip('-').isdigit():
                res['fontSize'] = f'{abs(int(pl))}px'
            elif pl == 'bold':
                res['fontWeight'] = '700'
            elif pl == 'italic':
                res['fontStyle'] = 'italic'
            elif pl == 'underline':
                res['textDecoration'] = 'underline'
        return res
    if isinstance(f, (tuple, list)):
        res = {}
        if len(f) >= 1 and f[0]:
            fam = str(f[0])
            if ' ' in fam and not fam.startswith('"'):
                fam = f'"{fam}"'
            res['fontFamily'] = f'{fam}, system-ui, sans-serif'
        if len(f) >= 2 and f[1] is not None:
            res['fontSize'] = f'{abs(int(f[1]))}px'
        if len(f) >= 3:
            mods = ' '.join(str(x).lower() for x in f[2:])
            if 'bold' in mods:
                res['fontWeight'] = '700'
            if 'italic' in mods:
                res['fontStyle'] = 'italic'
            if 'underline' in mods:
                res['textDecoration'] = 'underline'
            if 'overstrike' in mods:
                res['textDecoration'] = 'line-through'
        return res
    return {}

def _font_to_canvas(f):
    st = _parse_font(f)
    weight = st.get('fontWeight', '400')
    style = st.get('fontStyle', 'normal')
    size = st.get('fontSize', '14px')
    fam = st.get('fontFamily', 'system-ui, sans-serif')
    return f'{style} {weight} {size} {fam}'

def _pad_pair(v):
    if isinstance(v, (tuple, list)):
        return int(v[0]), int(v[1] if len(v) > 1 else v[0])
    n = int(v or 0)
    return n, n

def _norm_key(ev):
    k = str(getattr(ev, 'key', '') or '')
    m = {
        'ArrowUp': 'Up', 'ArrowDown': 'Down', 'ArrowLeft': 'Left', 'ArrowRight': 'Right',
        ' ': 'space', 'Enter': 'Return', 'Escape': 'Escape', 'Backspace': 'BackSpace',
        'Tab': 'Tab', 'Delete': 'Delete', 'Shift': 'Shift_L', 'Control': 'Control_L',
    }
    keysym = m.get(k, k)
    ch = k if len(k) == 1 else ('\r' if k == 'Enter' else '')
    return keysym, ch

class Event:
    def __init__(self, widget=None, x=0, y=0, keysym='', char='', keycode=0, num=1):
        self.widget = widget
        self.x = int(x)
        self.y = int(y)
        self.x_root = int(x)
        self.y_root = int(y)
        self.keysym = keysym
        self.char = char
        self.keycode = keycode
        self.num = num

class _TkFont:
    def __init__(self, family='Segoe UI', size=12, weight='normal', slant='roman', underline=0, overstrike=0, **kw):
        self.family = family
        self.size = size
        self.weight = weight
        self.slant = slant
        self.underline = underline
        self.overstrike = overstrike
    def actual_tuple(self):
        mods = []
        if str(self.weight).lower() == 'bold': mods.append('bold')
        if str(self.slant).lower() == 'italic': mods.append('italic')
        if self.underline: mods.append('underline')
        if self.overstrike: mods.append('overstrike')
        return (self.family, self.size, ' '.join(mods))
    def configure(self, **kw):
        for k, v in kw.items():
            setattr(self, k, v)
    config = configure

class Variable:
    _default = ''
    def __init__(self, master=None, value=None, name=None):
        self._val = self._default if value is None else self._cast(value)
        self._traces = []
        self._bindings = []
    def _cast(self, v):
        return v
    def get(self):
        return self._val
    def set(self, value):
        self._val = self._cast(value)
        for fn in list(self._bindings):
            try: fn(self._val)
            except Exception: pass
        for mode, cb in list(self._traces):
            if mode in ('write', 'w'):
                try: cb('', '', mode)
                except TypeError:
                    try: cb()
                    except Exception: pass
                except Exception: pass
    def trace_add(self, mode, callback):
        self._traces.append((mode, callback))
        return str(len(self._traces))
    def trace(self, mode, callback):
        return self.trace_add('write' if mode == 'w' else mode, callback)
    def _attach(self, fn):
        self._bindings.append(fn)

class StringVar(Variable):
    _default = ''
    def _cast(self, v): return '' if v is None else str(v)

class IntVar(Variable):
    _default = 0
    def _cast(self, v):
        try: return int(float(v))
        except Exception: return 0

class DoubleVar(Variable):
    _default = 0.0
    def _cast(self, v):
        try: return float(v)
        except Exception: return 0.0

class BooleanVar(Variable):
    _default = False
    def _cast(self, v): return bool(v)

class Widget:
    _tag = 'div'
    def __init__(self, master=None, **kw):
        global _ACTIVE_ROOT
        if master is None and not isinstance(self, (Tk, Toplevel)):
            master = _ACTIVE_ROOT or Tk()
        self.master = master
        self.children = []
        self._opts = {}
        self._geom = None
        self._layout_mode = None
        self._key_binds = {}
        self._el = self._create_el()
        if master is not None and hasattr(master, 'children'):
            master.children.append(self)
        if kw:
            self.configure(**kw)

    def _create_el(self):
        return js.document.createElement(self._tag)

    def _container_el(self):
        return self._el

    def _apply_common_opt(self, k, v):
        st = self._el.style
        if k in ('bg', 'background') and v is not None:
            st.backgroundColor = str(v)
        elif k in ('fg', 'foreground') and v is not None:
            st.color = str(v)
        elif k == 'font' and v is not None:
            for fk, fv in _parse_font(v).items():
                setattr(st, fk, fv)
        elif k == 'padx' and v is not None:
            l, r = _pad_pair(v)
            st.paddingLeft = f'{l}px'
            st.paddingRight = f'{r}px'
        elif k == 'pady' and v is not None:
            t, b = _pad_pair(v)
            st.paddingTop = f'{t}px'
            st.paddingBottom = f'{b}px'
        elif k in ('bd', 'borderwidth') and v is not None:
            st.borderWidth = f'{int(v)}px'
            if not st.borderStyle:
                st.borderStyle = 'solid'
        elif k == 'relief' and v is not None:
            rv = str(v).lower()
            if rv == 'flat':
                st.border = 'none'
            elif rv == 'solid':
                st.border = '1px solid rgba(148,163,184,0.55)'
            elif rv == 'sunken':
                st.border = '1px inset rgba(148,163,184,0.55)'
            else:
                st.border = '1px solid rgba(148,163,184,0.45)'
        elif k == 'justify' and v is not None:
            st.textAlign = str(v)
        elif k == 'anchor' and v is not None:
            av = str(v).lower()
            if 'w' in av: st.textAlign = 'left'
            elif 'e' in av: st.textAlign = 'right'
            else: st.textAlign = 'center'
        elif k == 'cursor' and v is not None:
            st.cursor = 'pointer' if str(v) in ('hand2', 'hand1', 'pointer') else str(v)
        elif k == 'state' and v is not None:
            self._el.disabled = (str(v).lower() == 'disabled')
            st.opacity = '0.55' if str(v).lower() == 'disabled' else '1'
        elif k == 'wraplength' and v is not None:
            st.maxWidth = f'{int(v)}px'
            st.whiteSpace = 'normal'
        elif k == 'highlightthickness' and int(v or 0) == 0:
            st.outline = 'none'

    def configure(self, cnf=None, **kw):
        if isinstance(cnf, dict):
            kw = {**cnf, **kw}
        for k, v in kw.items():
            self._opts[k] = v
            self._apply_opt(k, v)
        return self
    config = configure

    def _apply_opt(self, k, v):
        self._apply_common_opt(k, v)

    def cget(self, key):
        return self._opts.get(key, '')

    def __getitem__(self, key):
        return self.cget(key)

    def __setitem__(self, key, value):
        self.configure(**{key: value})

    def _mount_in_master(self, mode):
        if self.master is None:
            return
        parent = self.master._container_el()
        if self._el.parentElement != parent:
            parent.appendChild(self._el)
        if mode == 'grid' and self.master._layout_mode != 'grid':
            self.master._layout_mode = 'grid'
            parent.style.display = 'grid'
            parent.style.alignItems = 'center'
            parent.style.justifyItems = 'stretch'
            parent.style.gap = '4px'
        elif mode == 'pack' and self.master._layout_mode not in ('pack-row', 'pack-col'):
            self.master._layout_mode = 'pack-col'
            parent.style.display = 'flex'
            parent.style.flexDirection = 'column'
            parent.style.alignItems = 'center'
        elif mode == 'place':
            if not parent.style.position:
                parent.style.position = 'relative'

    def pack(self, side=TOP, fill=NONE, expand=False, padx=0, pady=0, ipadx=0, ipady=0, anchor=CENTER, **kw):
        self._geom = 'pack'
        self._mount_in_master('pack')
        parent = self.master._container_el() if self.master else None
        if parent is not None and side in (LEFT, RIGHT):
            parent.style.flexDirection = 'row'
            parent.style.flexWrap = 'wrap'
            parent.style.justifyContent = 'flex-start' if side == LEFT else 'flex-end'
            parent.style.alignItems = 'center'
            self.master._layout_mode = 'pack-row'
        elif parent is not None and side == BOTTOM:
            self._el.style.order = '99'
        st = self._el.style
        pl, pr = _pad_pair(padx)
        pt, pb = _pad_pair(pady)
        st.marginLeft = f'{pl}px'
        st.marginRight = f'{pr}px'
        st.marginTop = f'{pt}px'
        st.marginBottom = f'{pb}px'
        if ipadx:
            st.paddingLeft = f'{int(ipadx)}px'
            st.paddingRight = f'{int(ipadx)}px'
        if ipady:
            st.paddingTop = f'{int(ipady)}px'
            st.paddingBottom = f'{int(ipady)}px'
        if fill in (X, BOTH):
            st.alignSelf = 'stretch'
            if self.master and self.master._layout_mode == 'pack-col':
                st.width = f'calc(100% - {pl + pr}px)'
        if fill in (Y, BOTH) or expand:
            st.flexGrow = '1'
        if anchor in (W, NW, SW):
            st.alignSelf = 'flex-start'
        elif anchor in (E, NE, SE):
            st.alignSelf = 'flex-end'
        return self

    def grid(self, row=0, column=0, rowspan=1, columnspan=1, sticky='', padx=0, pady=0, ipadx=0, ipady=0, **kw):
        self._geom = 'grid'
        self._mount_in_master('grid')
        st = self._el.style
        st.gridRow = f'{int(row) + 1} / span {int(rowspan)}'
        st.gridColumn = f'{int(column) + 1} / span {int(columnspan)}'
        pl, pr = _pad_pair(padx)
        pt, pb = _pad_pair(pady)
        st.margin = f'{pt}px {pr}px {pb}px {pl}px'
        if ipadx:
            st.paddingLeft = f'{int(ipadx)}px'
            st.paddingRight = f'{int(ipadx)}px'
        if ipady:
            st.paddingTop = f'{int(ipady)}px'
            st.paddingBottom = f'{int(ipady)}px'
        s = str(sticky or '').lower()
        if 'e' in s and 'w' in s:
            st.justifySelf = 'stretch'
        elif 'w' in s:
            st.justifySelf = 'start'
        elif 'e' in s:
            st.justifySelf = 'end'
        if 'n' in s and 's' in s:
            st.alignSelf = 'stretch'
        elif 'n' in s:
            st.alignSelf = 'start'
        elif 's' in s:
            st.alignSelf = 'end'
        return self

    def place(self, x=None, y=None, relx=None, rely=None, width=None, height=None, anchor=NW, **kw):
        self._geom = 'place'
        self._mount_in_master('place')
        st = self._el.style
        st.position = 'absolute'
        if x is not None: st.left = f'{float(x)}px'
        elif relx is not None: st.left = f'{float(relx)*100:.2f}%'
        if y is not None: st.top = f'{float(y)}px'
        elif rely is not None: st.top = f'{float(rely)*100:.2f}%'
        if width is not None: st.width = f'{float(width)}px'
        if height is not None: st.height = f'{float(height)}px'
        a = str(anchor or 'nw').lower()
        tx = '-50%' if a in ('n', 's', 'center') else ('-100%' if 'e' in a else '0')
        ty = '-50%' if a in ('w', 'e', 'center') else ('-100%' if 's' in a else '0')
        if tx != '0' or ty != '0':
            st.transform = f'translate({tx}, {ty})'
        return self

    def pack_forget(self):
        if self._el.parentElement:
            self._el.parentElement.removeChild(self._el)
    grid_forget = pack_forget
    place_forget = pack_forget

    def destroy(self):
        for c in list(self.children):
            try: c.destroy()
            except Exception: pass
        self.children.clear()
        if self._el.parentElement:
            self._el.parentElement.removeChild(self._el)

    def _rel_xy(self, ev):
        el = self._el
        rect = el.getBoundingClientRect()
        rx = ev.clientX - rect.left
        ry = ev.clientY - rect.top
        if str(getattr(el, 'tagName', '')).upper() == 'CANVAS' and rect.width > 0 and rect.height > 0:
            rx = rx * (el.width / rect.width)
            ry = ry * (el.height / rect.height)
        return rx, ry

    def bind(self, sequence, func, add=None):
        seq = str(sequence)
        el = self._el
        if seq in ('<Button-1>', '<ButtonPress-1>', '<Button>'):
            def _on_down(ev):
                try: el.focus()
                except Exception: pass
                rx, ry = self._rel_xy(ev)
                func(Event(self, rx, ry, num=1))
            el.addEventListener('pointerdown', _keep(_on_down))
        elif seq in ('<Button-3>',):
            def _on_r(ev):
                ev.preventDefault()
                rx, ry = self._rel_xy(ev)
                func(Event(self, rx, ry, num=3))
            el.addEventListener('contextmenu', _keep(_on_r))
        elif seq == '<Double-Button-1>':
            def _on_dbl(ev):
                rx, ry = self._rel_xy(ev)
                func(Event(self, rx, ry, num=1))
            el.addEventListener('dblclick', _keep(_on_dbl))
        elif seq in ('<B1-Motion>',):
            def _on_drag(ev):
                if ev.buttons & 1:
                    rx, ry = self._rel_xy(ev)
                    func(Event(self, rx, ry, num=1))
            el.addEventListener('pointermove', _keep(_on_drag))
        elif seq in ('<Motion>',):
            def _on_mv(ev):
                rx, ry = self._rel_xy(ev)
                func(Event(self, rx, ry))
            el.addEventListener('pointermove', _keep(_on_mv))
        elif seq in ('<ButtonRelease-1>', '<ButtonRelease>'):
            def _on_up(ev):
                rx, ry = self._rel_xy(ev)
                func(Event(self, rx, ry, num=1))
            el.addEventListener('pointerup', _keep(_on_up))
        elif seq == '<<ComboboxSelected>>':
            el.addEventListener('change', _keep(lambda ev: func(Event(self))))
        elif seq == '<<ListboxSelect>>':
            el.addEventListener('change', _keep(lambda ev: func(Event(self))))
        else:
            # События клавиатуры: <Key>, <KeyPress>, <KeyRelease>, <Up>, <Return>, <space>, <KeyPress-a>, <KeyRelease-w>, 'a'
            is_release = seq.startswith('<KeyRelease')
            dom_ev = 'keyup' if is_release else 'keydown'
            target = js.window if isinstance(self, (Tk, Toplevel, Canvas)) else el
            if target is el and el.tabIndex < 0:
                el.tabIndex = 0
            def _on_key(ev):
                ks, ch = _norm_key(ev)
                if seq in ('<Key>', '<KeyPress>', '<KeyRelease>'):
                    if not is_release and ks in ('Up', 'Down', 'Left', 'Right', 'space'):
                        if getattr(ev.target, 'tagName', '') not in ('INPUT', 'TEXTAREA'):
                            ev.preventDefault()
                    func(Event(self, keysym=ks, char=ch))
                    return
                want = seq
                if want.startswith('<') and want.endswith('>'):
                    want = want[1:-1]
                    if want.startswith('KeyRelease-'):
                        want = want[11:]
                    elif want.startswith('KeyPress-'):
                        want = want[9:]
                    elif want.startswith('Key-'):
                        want = want[4:]
                if ks == want or ch == want or ks.lower() == want.lower():
                    if not is_release and ks in ('Up', 'Down', 'Left', 'Right', 'space'):
                        if getattr(ev.target, 'tagName', '') not in ('INPUT', 'TEXTAREA'):
                            ev.preventDefault()
                    func(Event(self, keysym=ks, char=ch))
            target.addEventListener(dom_ev, _keep(_on_key))
        return seq

    def bind_all(self, sequence, func, add=None):
        root = _ACTIVE_ROOT or self
        return root.bind(sequence, func, add=add)

    def after(self, ms, func=None, *args):
        global _TIMER_SEQ
        if func is None:
            return None
        _TIMER_SEQ += 1
        tid = f'after#{_TIMER_SEQ}'
        def _run():
            _TIMERS.pop(tid, None)
            try:
                func(*args)
            except Exception as exc:
                import traceback
                js.window.edpPyErr(traceback.format_exc())
        js_id = js.window.setTimeout(_keep(_run), max(1, int(ms)))
        _TIMERS[tid] = js_id
        return tid

    def after_cancel(self, tid):
        js_id = _TIMERS.pop(tid, None)
        if js_id is not None:
            js.window.clearTimeout(js_id)

    def focus_set(self):
        try: self._el.focus()
        except Exception: pass
    focus = focus_set

    def update(self): pass
    def update_idletasks(self): pass
    def winfo_width(self):
        return int(self._el.clientWidth or self._opts.get('width', 300) or 300)
    def winfo_height(self):
        return int(self._el.clientHeight or self._opts.get('height', 200) or 200)
    def winfo_children(self):
        return list(self.children)
    def grid_columnconfigure(self, idx, weight=0, **kw): pass
    def grid_rowconfigure(self, idx, weight=0, **kw): pass
    columnconfigure = grid_columnconfigure
    rowconfigure = grid_rowconfigure

class Tk(Widget):
    def __init__(self, screenName=None, baseName=None, className='Tk', **kw):
        global _ACTIVE_ROOT
        self._title = 'tk'
        self._menubar_el = None
        super().__init__(master=None, **kw)
        _ACTIVE_ROOT = self
        stage = js.window.edpEnsureTkStage()
        stage.innerHTML = ''
        stage.appendChild(self._win_el)

    def _create_el(self):
        win = js.document.createElement('div')
        win.className = 'edp-tk-win'
        bar = js.document.createElement('div')
        bar.className = 'edp-tk-bar'
        dots = js.document.createElement('div')
        dots.className = 'edp-tk-dots'
        dots.innerHTML = '<span class="d-r"></span><span class="d-y"></span><span class="d-g"></span>'
        ttl = js.document.createElement('div')
        ttl.className = 'edp-tk-title'
        ttl.textContent = 'tk'
        bar.appendChild(dots)
        bar.appendChild(ttl)
        body = js.document.createElement('div')
        body.className = 'edp-tk-body'
        win.appendChild(bar)
        win.appendChild(body)
        self._win_el = win
        self._title_el = ttl
        return body

    def title(self, string=None):
        if string is None:
            return self._title
        self._title = str(string)
        self._title_el.textContent = self._title
        return self._title

    def geometry(self, newGeometry=None):
        if not newGeometry:
            return f'{self.winfo_width()}x{self.winfo_height()}'
        m = re.match(r'^(\d+)x(\d+)', str(newGeometry).strip())
        if m:
            w, h = int(m.group(1)), int(m.group(2))
            self._win_el.style.width = f'min(100%, {max(240, w)}px)'
            self._el.style.minHeight = f'min(calc(100vh - 104px), {max(120, h)}px)'
        return str(newGeometry)

    def minsize(self, width=0, height=0):
        if width: self._win_el.style.minWidth = f'{int(width)}px'
        if height: self._el.style.minHeight = f'{int(height)}px'

    def maxsize(self, width=0, height=0): pass
    def resizable(self, width=None, height=None): pass
    def iconbitmap(self, *a, **kw): pass
    def attributes(self, *a, **kw): pass
    def protocol(self, name=None, func=None): pass
    def withdraw(self): self._win_el.style.display = 'none'
    def deiconify(self): self._win_el.style.display = 'flex'
    def quit(self):
        for tid in list(_TIMERS.keys()):
            self.after_cancel(tid)
    def destroy(self):
        self.quit()
        super().destroy()
        if self._win_el.parentElement:
            self._win_el.parentElement.removeChild(self._win_el)
    def mainloop(self, n=0):
        # В браузере цикл событий не блокирует поток — виджеты и after() продолжают работать интерактивно
        js.window.edpSetStatus('Tkinter активен — кликайте по кнопкам и виджетам в окне')

    def _apply_opt(self, k, v):
        if k == 'menu' and isinstance(v, Menu):
            if self._menubar_el and self._menubar_el.parentElement:
                self._menubar_el.parentElement.removeChild(self._menubar_el)
            bar = v._render_menubar()
            self._menubar_el = bar
            self._win_el.insertBefore(bar, self._el)
            return
        super()._apply_opt(k, v)

class Toplevel(Tk):
    def __init__(self, master=None, **kw):
        self._title = 'Toplevel'
        self._menubar_el = None
        Widget.__init__(self, master=master, **kw)
        stage = js.window.edpEnsureTkStage()
        self._win_el.style.marginTop = '12px'
        stage.appendChild(self._win_el)

class Frame(Widget):
    def _create_el(self):
        el = js.document.createElement('div')
        el.className = 'edp-tk-frame'
        return el
    def _apply_opt(self, k, v):
        if k == 'width' and v: self._el.style.minWidth = f'{int(v)}px'
        elif k == 'height' and v: self._el.style.minHeight = f'{int(v)}px'
        else: super()._apply_opt(k, v)

class LabelFrame(Frame):
    def _create_el(self):
        fs = js.document.createElement('fieldset')
        fs.className = 'edp-tk-labelframe'
        lg = js.document.createElement('legend')
        lg.className = 'edp-tk-legend'
        fs.appendChild(lg)
        inner = js.document.createElement('div')
        inner.className = 'edp-tk-frame'
        fs.appendChild(inner)
        self._legend = lg
        self._inner = inner
        return fs
    def _container_el(self):
        return self._inner
    def _apply_opt(self, k, v):
        if k == 'text':
            self._legend.textContent = '' if v is None else str(v)
        else:
            super()._apply_opt(k, v)

class Label(Widget):
    def _create_el(self):
        el = js.document.createElement('div')
        el.className = 'edp-tk-label'
        return el
    def _apply_opt(self, k, v):
        if k == 'text':
            self._el.textContent = '' if v is None else str(v)
        elif k == 'textvariable' and isinstance(v, Variable):
            self._el.textContent = str(v.get())
            v._attach(lambda val: setattr(self._el, 'textContent', str(val)))
        elif k == 'width' and v:
            self._el.style.minWidth = f'{int(v) * 8}px'
        elif k == 'height' and v:
            self._el.style.minHeight = f'{int(v) * 20}px'
        else:
            super()._apply_opt(k, v)

Message = Label

class Button(Widget):
    def _create_el(self):
        el = js.document.createElement('button')
        el.type = 'button'
        el.className = 'edp-tk-btn'
        self._cmd = None
        def _click(ev):
            if self._cmd:
                try:
                    self._cmd()
                except Exception:
                    import traceback
                    js.window.edpPyErr(traceback.format_exc())
        el.addEventListener('click', _keep(_click))
        return el
    def _apply_opt(self, k, v):
        if k == 'text':
            self._el.textContent = '' if v is None else str(v)
        elif k == 'textvariable' and isinstance(v, Variable):
            self._el.textContent = str(v.get())
            v._attach(lambda val: setattr(self._el, 'textContent', str(val)))
        elif k == 'command':
            self._cmd = v
        elif k == 'width' and v:
            self._el.style.minWidth = f'{int(v) * 9 + 14}px'
        elif k == 'height' and v:
            self._el.style.minHeight = f'{int(v) * 24}px'
        elif k in ('activebackground', 'activeforeground'):
            pass
        else:
            super()._apply_opt(k, v)
    def invoke(self):
        if self._cmd:
            return self._cmd()

class Entry(Widget):
    def _create_el(self):
        el = js.document.createElement('input')
        el.type = 'text'
        el.className = 'edp-tk-entry'
        self._var = None
        def _on_in(ev):
            if self._var is not None:
                self._var.set(el.value)
        el.addEventListener('input', _keep(_on_in))
        return el
    def _apply_opt(self, k, v):
        if k == 'show':
            self._el.type = 'password' if v else 'text'
        elif k == 'width' and v:
            self._el.style.width = f'{max(40, int(v) * 9 + 14)}px'
        elif k == 'textvariable' and isinstance(v, Variable):
            self._var = v
            self._el.value = str(v.get())
            v._attach(lambda val: setattr(self._el, 'value', str(val)) if self._el.value != str(val) else None)
        else:
            super()._apply_opt(k, v)
    def get(self):
        return str(self._el.value)
    def delete(self, first, last=None):
        s = str(self._el.value)
        i1 = 0 if first in (0, '0') else (len(s) if first == END else int(first))
        if last is None:
            res = s[:i1] + s[i1 + 1:]
        else:
            i2 = len(s) if last == END else int(last)
            res = s[:i1] + s[i2:]
        self._el.value = res
        if self._var is not None:
            self._var.set(res)
    def insert(self, index, string):
        s = str(self._el.value)
        idx = len(s) if index in (END, INSERT) else int(index)
        res = s[:idx] + str(string) + s[idx:]
        self._el.value = res
        if self._var is not None:
            self._var.set(res)

class Spinbox(Entry):
    def _create_el(self):
        el = super()._create_el()
        el.type = 'number'
        return el
    def _apply_opt(self, k, v):
        if k in ('from_', 'from'): self._el.min = str(v)
        elif k == 'to': self._el.max = str(v)
        elif k == 'increment': self._el.step = str(v)
        else: super()._apply_opt(k, v)

class Text(Widget):
    def _create_el(self):
        el = js.document.createElement('textarea')
        el.className = 'edp-tk-text'
        el.rows = 6
        el.cols = 34
        return el
    def _apply_opt(self, k, v):
        if k == 'width' and v: self._el.cols = int(v)
        elif k == 'height' and v: self._el.rows = int(v)
        else: super()._apply_opt(k, v)
    def get(self, index1='1.0', index2=END):
        return str(self._el.value)
    def insert(self, index, chars, *args):
        if str(index) == '1.0':
            self._el.value = str(chars) + str(self._el.value)
        else:
            self._el.value = str(self._el.value) + str(chars)
    def delete(self, index1, index2=None):
        if str(index1) == '1.0' and (index2 == END or str(index2).startswith('end')):
            self._el.value = ''
        else:
            self._el.value = ''
    def see(self, index):
        self._el.scrollTop = self._el.scrollHeight

class Checkbutton(Widget):
    def _create_el(self):
        lbl = js.document.createElement('label')
        lbl.className = 'edp-tk-check'
        cb = js.document.createElement('input')
        cb.type = 'checkbox'
        sp = js.document.createElement('span')
        lbl.appendChild(cb)
        lbl.appendChild(sp)
        self._cb = cb
        self._sp = sp
        self._var = None
        self._cmd = None
        def _chg(ev):
            if self._var is not None:
                self._var.set(bool(cb.checked))
            if self._cmd:
                try: self._cmd()
                except Exception:
                    import traceback
                    js.window.edpPyErr(traceback.format_exc())
        cb.addEventListener('change', _keep(_chg))
        return lbl
    def _apply_opt(self, k, v):
        if k == 'text': self._sp.textContent = str(v)
        elif k == 'variable' and isinstance(v, Variable):
            self._var = v
            self._cb.checked = bool(v.get())
            v._attach(lambda val: setattr(self._cb, 'checked', bool(val)))
        elif k == 'command': self._cmd = v
        else: super()._apply_opt(k, v)
    def select(self):
        self._cb.checked = True
        if self._var: self._var.set(True)
    def deselect(self):
        self._cb.checked = False
        if self._var: self._var.set(False)

class Radiobutton(Widget):
    def _create_el(self):
        lbl = js.document.createElement('label')
        lbl.className = 'edp-tk-check'
        rb = js.document.createElement('input')
        rb.type = 'radio'
        sp = js.document.createElement('span')
        lbl.appendChild(rb)
        lbl.appendChild(sp)
        self._rb = rb
        self._sp = sp
        self._var = None
        self._val = ''
        self._cmd = None
        def _chg(ev):
            if rb.checked:
                if self._var is not None:
                    self._var.set(self._val)
                if self._cmd:
                    try: self._cmd()
                    except Exception:
                        import traceback
                        js.window.edpPyErr(traceback.format_exc())
        rb.addEventListener('change', _keep(_chg))
        return lbl
    def _apply_opt(self, k, v):
        if k == 'text': self._sp.textContent = str(v)
        elif k == 'value':
            self._val = v
            if self._var is not None:
                self._rb.checked = (self._var.get() == self._val)
        elif k == 'variable' and isinstance(v, Variable):
            self._var = v
            self._rb.name = f'tk_radio_{id(v)}'
            self._rb.checked = (v.get() == self._val)
            v._attach(lambda val: setattr(self._rb, 'checked', val == self._val))
        elif k == 'command': self._cmd = v
        else: super()._apply_opt(k, v)

class Scale(Widget):
    def _create_el(self):
        wrap = js.document.createElement('div')
        wrap.className = 'edp-tk-scale-wrap'
        inp = js.document.createElement('input')
        inp.type = 'range'
        inp.min = '0'
        inp.max = '100'
        inp.value = '0'
        inp.className = 'edp-tk-scale'
        val_el = js.document.createElement('span')
        val_el.className = 'edp-tk-scale-val'
        val_el.textContent = '0'
        wrap.appendChild(inp)
        wrap.appendChild(val_el)
        self._inp = inp
        self._val_el = val_el
        self._var = None
        self._cmd = None
        def _on_in(ev):
            val_el.textContent = str(inp.value)
            if self._var is not None:
                self._var.set(float(inp.value))
            if self._cmd:
                try: self._cmd(inp.value)
                except Exception:
                    import traceback
                    js.window.edpPyErr(traceback.format_exc())
        inp.addEventListener('input', _keep(_on_in))
        return wrap
    def _apply_opt(self, k, v):
        if k in ('from_', 'from'): self._inp.min = str(v)
        elif k == 'to': self._inp.max = str(v)
        elif k == 'resolution': self._inp.step = str(v)
        elif k == 'length' and v: self._inp.style.width = f'{int(v)}px'
        elif k == 'command': self._cmd = v
        elif k == 'variable' and isinstance(v, Variable):
            self._var = v
            self._inp.value = str(v.get())
            self._val_el.textContent = str(v.get())
        elif k == 'label' and v:
            self._val_el.textContent = f'{v}: {self._inp.value}'
        else:
            super()._apply_opt(k, v)
    def get(self):
        fv = float(self._inp.value)
        return int(fv) if fv.is_integer() else fv
    def set(self, v):
        self._inp.value = str(v)
        self._val_el.textContent = str(v)
        if self._var is not None:
            self._var.set(v)

class Listbox(Widget):
    def _create_el(self):
        sel = js.document.createElement('select')
        sel.multiple = True
        sel.size = 6
        sel.className = 'edp-tk-listbox'
        return sel
    def _apply_opt(self, k, v):
        if k == 'height' and v: self._el.size = max(2, int(v))
        elif k == 'width' and v: self._el.style.minWidth = f'{int(v)*8+16}px'
        else: super()._apply_opt(k, v)
    def insert(self, index, *elements):
        for el in elements:
            opt = js.document.createElement('option')
            opt.textContent = str(el)
            if index == END or index == 'end' or int(index) >= self._el.options.length:
                self._el.appendChild(opt)
            else:
                self._el.insertBefore(opt, self._el.options[int(index)])
    def delete(self, first, last=None):
        n = self._el.options.length
        i1 = n - 1 if first == END else max(0, int(first))
        i2 = (n - 1 if last == END else int(last)) if last is not None else i1
        for i in range(min(n - 1, i2), i1 - 1, -1):
            self._el.remove(i)
    def curselection(self):
        res = []
        for i in range(self._el.options.length):
            if self._el.options[i].selected:
                res.append(i)
        return tuple(res)
    def get(self, first, last=None):
        n = self._el.options.length
        if n == 0:
            return '' if last is None else ()
        i1 = n - 1 if first == END else int(first)
        if last is None:
            return str(self._el.options[i1].textContent) if 0 <= i1 < n else ''
        i2 = n - 1 if last == END else int(last)
        return tuple(str(self._el.options[i].textContent) for i in range(max(0, i1), min(n, i2 + 1)))
    def size(self):
        return int(self._el.options.length)

class Scrollbar(Widget):
    def _create_el(self):
        el = js.document.createElement('div')
        el.style.display = 'none'
        return el
    def set(self, *a): pass

class Menu(Widget):
    def __init__(self, master=None, tearoff=1, **kw):
        self._items = []
        super().__init__(master=master, **kw)
    def add_command(self, label='', command=None, **kw):
        self._items.append(('cmd', str(label), command))
    def add_separator(self):
        self._items.append(('sep', '', None))
    def add_cascade(self, label='', menu=None, **kw):
        self._items.append(('cascade', str(label), menu))
    def _render_menubar(self):
        bar = js.document.createElement('div')
        bar.className = 'edp-tk-menubar'
        for kind, lbl, obj in self._items:
            if kind == 'cmd':
                b = js.document.createElement('button')
                b.type = 'button'
                b.className = 'edp-tk-mbtn'
                b.textContent = lbl
                if obj:
                    b.addEventListener('click', _keep(lambda ev, fn=obj: fn()))
                bar.appendChild(b)
            elif kind == 'cascade' and isinstance(obj, Menu):
                det = js.document.createElement('details')
                det.className = 'edp-tk-mgroup'
                sm = js.document.createElement('summary')
                sm.textContent = lbl
                det.appendChild(sm)
                drop = js.document.createElement('div')
                drop.className = 'edp-tk-mdrop'
                for sk, sl, so in obj._items:
                    if sk == 'sep':
                        drop.appendChild(js.document.createElement('hr'))
                    elif sk == 'cmd':
                        mi = js.document.createElement('button')
                        mi.type = 'button'
                        mi.textContent = sl
                        def _pick(ev, fn=so, d=det):
                            d.open = False
                            if fn: fn()
                        mi.addEventListener('click', _keep(_pick))
                        drop.appendChild(mi)
                det.appendChild(drop)
                bar.appendChild(det)
        return bar

class PhotoImage:
    def __init__(self, name=None, file=None, data=None, width=0, height=0, **kw):
        self._img = js.Image.new()
        self._w = int(width or 0)
        self._h = int(height or 0)
        if file:
            import base64, mimetypes
            with open(file, 'rb') as fp:
                raw = fp.read()
            mime = mimetypes.guess_type(file)[0] or 'image/png'
            self._img.src = f'data:{mime};base64,' + base64.b64encode(raw).decode('ascii')
        elif data:
            self._img.src = f'data:image/png;base64,{data}'
    def width(self): return int(self._img.naturalWidth or self._w)
    def height(self): return int(self._img.naturalHeight or self._h)

class Canvas(Widget):
    def _create_el(self):
        cv = js.document.createElement('canvas')
        cv.width = 400
        cv.height = 300
        cv.tabIndex = 0
        cv.className = 'edp-tk-canvas'
        cv.style.aspectRatio = '400 / 300'
        self._ctx = cv.getContext('2d')
        self._items = {}
        self._order = []
        self._seq = 0
        self._bg = '#ffffff'
        self._dirty = False
        return cv

    def _mount_in_master(self, mode):
        super()._mount_in_master(mode)
        # Если в окне Tk есть Canvas (игра/рисовалка), убираем лишние белые поля и скроллбар для чистого вида
        root = self.master
        while root is not None and not isinstance(root, (Tk, Toplevel)):
            root = getattr(root, 'master', None)
        if root is not None and hasattr(root, '_win_el'):
            if len(root.children) <= 2:
                root._win_el.classList.add('edp-tk-has-canvas')

    def _apply_opt(self, k, v):
        if k == 'width' and v:
            self._el.width = int(v)
            self._el.style.aspectRatio = f'{self._el.width} / {self._el.height}'
            self._schedule_draw()
        elif k == 'height' and v:
            self._el.height = int(v)
            self._el.style.aspectRatio = f'{self._el.width} / {self._el.height}'
            self._schedule_draw()
        elif k in ('bg', 'background') and v is not None:
            self._bg = str(v)
            self._el.style.backgroundColor = self._bg
            self._schedule_draw()
        else:
            super()._apply_opt(k, v)

    def _flat_coords(self, args):
        out = []
        for a in args:
            if isinstance(a, (list, tuple)):
                out.extend(float(x) for x in a)
            else:
                out.append(float(a))
        return out

    def _add_item(self, kind, coords, kw):
        self._seq += 1
        iid = self._seq
        tags = kw.pop('tags', kw.pop('tag', ()))
        if isinstance(tags, str): tags = [tags]
        else: tags = list(tags or [])
        self._items[iid] = {'id': iid, 'kind': kind, 'coords': list(coords), 'kw': dict(kw), 'tags': set(tags)}
        self._order.append(iid)
        self._draw_now()
        return iid

    def create_rectangle(self, *args, **kw):
        kw.setdefault('outline', '#000000')
        return self._add_item('rect', self._flat_coords(args), kw)

    def create_oval(self, *args, **kw):
        kw.setdefault('outline', '#000000')
        return self._add_item('oval', self._flat_coords(args), kw)

    def create_line(self, *args, **kw):
        kw.setdefault('fill', '#000000')
        return self._add_item('line', self._flat_coords(args), kw)

    def create_polygon(self, *args, **kw):
        kw.setdefault('fill', '#000000')
        return self._add_item('poly', self._flat_coords(args), kw)

    def create_arc(self, *args, **kw):
        kw.setdefault('outline', '#000000')
        return self._add_item('arc', self._flat_coords(args), kw)

    def create_text(self, *args, **kw):
        kw.setdefault('fill', '#000000')
        return self._add_item('text', self._flat_coords(args), kw)

    def create_image(self, *args, **kw):
        return self._add_item('image', self._flat_coords(args), kw)

    def _resolve_ids(self, target):
        if target == ALL or target == 'all':
            return list(self._order)
        if isinstance(target, int):
            return [target] if target in self._items else []
        t = str(target)
        return [iid for iid in self._order if t in self._items[iid]['tags']]

    def coords(self, item, *args):
        ids = self._resolve_ids(item)
        if not ids:
            return []
        if not args:
            return list(self._items[ids[0]]['coords'])
        nc = self._flat_coords(args)
        for iid in ids:
            self._items[iid]['coords'] = list(nc)
        self._draw_now()
        return nc

    def move(self, item, dx, dy):
        dx, dy = float(dx), float(dy)
        for iid in self._resolve_ids(item):
            cs = self._items[iid]['coords']
            for i in range(0, len(cs) - 1, 2):
                cs[i] += dx
                cs[i + 1] += dy
        self._draw_now()

    def itemconfig(self, item, **kw):
        for iid in self._resolve_ids(item):
            self._items[iid]['kw'].update(kw)
        self._draw_now()
    itemconfigure = itemconfig

    def delete(self, *targets):
        for t in targets:
            for iid in self._resolve_ids(t):
                self._items.pop(iid, None)
                if iid in self._order:
                    self._order.remove(iid)
        self._draw_now()

    def tag_raise(self, item):
        for iid in self._resolve_ids(item):
            if iid in self._order:
                self._order.remove(iid)
                self._order.append(iid)
        self._draw_now()

    def tag_lower(self, item):
        for iid in self._resolve_ids(item):
            if iid in self._order:
                self._order.remove(iid)
                self._order.insert(0, iid)
        self._draw_now()

    def bbox(self, item):
        ids = self._resolve_ids(item)
        xs, ys = [], []
        for iid in ids:
            cs = self._items[iid]['coords']
            xs.extend(cs[0::2])
            ys.extend(cs[1::2])
        if not xs:
            return None
        return (min(xs), min(ys), max(xs), max(ys))

    def find_withtag(self, tag):
        return tuple(self._resolve_ids(tag))

    def find_overlapping(self, x1, y1, x2, y2):
        ax1, ax2 = min(x1, x2), max(x1, x2)
        ay1, ay2 = min(y1, y2), max(y1, y2)
        hit = []
        for iid in self._order:
            bb = self.bbox(iid)
            if bb and not (bb[2] < ax1 or bb[0] > ax2 or bb[3] < ay1 or bb[1] > ay2):
                hit.append(iid)
        return tuple(hit)

    def _schedule_draw(self):
        self._draw_now()

    def _draw_now(self):
        ctx = self._ctx
        w, h = self._el.width, self._el.height
        ctx.clearRect(0, 0, w, h)
        if self._bg:
            ctx.fillStyle = self._bg
            ctx.fillRect(0, 0, w, h)
        for iid in self._order:
            it = self._items.get(iid)
            if not it:
                continue
            kw = it['kw']
            if kw.get('state') == HIDDEN:
                continue
            c = it['coords']
            k = it['kind']
            fill = kw.get('fill', '')
            outline = kw.get('outline', '')
            lw = float(kw.get('width', 1) or 1)
            ctx.save()
            ctx.lineWidth = lw
            ctx.lineCap = 'round'
            ctx.lineJoin = 'round'
            if k == 'rect' and len(c) >= 4:
                x, y, rw, rh = min(c[0], c[2]), min(c[1], c[3]), abs(c[2] - c[0]), abs(c[3] - c[1])
                if fill:
                    ctx.fillStyle = str(fill)
                    ctx.fillRect(x, y, rw, rh)
                if outline:
                    ctx.strokeStyle = str(outline)
                    ctx.strokeRect(x, y, rw, rh)
            elif k == 'oval' and len(c) >= 4:
                cx, cy = (c[0] + c[2]) / 2.0, (c[1] + c[3]) / 2.0
                rx, ry = abs(c[2] - c[0]) / 2.0, abs(c[3] - c[1]) / 2.0
                ctx.beginPath()
                ctx.ellipse(cx, cy, max(0.1, rx), max(0.1, ry), 0, 0, math.tau)
                if fill:
                    ctx.fillStyle = str(fill)
                    ctx.fill()
                if outline:
                    ctx.strokeStyle = str(outline)
                    ctx.stroke()
            elif k == 'line' and len(c) >= 4:
                ctx.beginPath()
                ctx.moveTo(c[0], c[1])
                for i in range(2, len(c) - 1, 2):
                    ctx.lineTo(c[i], c[i + 1])
                ctx.strokeStyle = str(fill or '#000')
                ctx.stroke()
            elif k == 'poly' and len(c) >= 6:
                ctx.beginPath()
                ctx.moveTo(c[0], c[1])
                for i in range(2, len(c) - 1, 2):
                    ctx.lineTo(c[i], c[i + 1])
                ctx.closePath()
                if fill:
                    ctx.fillStyle = str(fill)
                    ctx.fill()
                if outline:
                    ctx.strokeStyle = str(outline)
                    ctx.stroke()
            elif k == 'arc' and len(c) >= 4:
                cx, cy = (c[0] + c[2]) / 2.0, (c[1] + c[3]) / 2.0
                rx, ry = max(0.1, abs(c[2] - c[0]) / 2.0), max(0.1, abs(c[3] - c[1]) / 2.0)
                st_deg = float(kw.get('start', 0))
                ext_deg = float(kw.get('extent', 90))
                a1 = -math.radians(st_deg)
                a2 = -math.radians(st_deg + ext_deg)
                ctx.beginPath()
                if kw.get('style', PIESLICE) == PIESLICE:
                    ctx.moveTo(cx, cy)
                ctx.ellipse(cx, cy, rx, ry, 0, a1, a2, ext_deg >= 0)
                if kw.get('style', PIESLICE) != ARC:
                    ctx.closePath()
                if fill and kw.get('style', PIESLICE) != ARC:
                    ctx.fillStyle = str(fill)
                    ctx.fill()
                if outline:
                    ctx.strokeStyle = str(outline)
                    ctx.stroke()
            elif k == 'text' and len(c) >= 2:
                ctx.font = _font_to_canvas(kw.get('font'))
                ctx.fillStyle = str(fill or '#000')
                anch = str(kw.get('anchor', CENTER)).lower()
                ctx.textAlign = 'left' if 'w' in anch else ('right' if 'e' in anch else 'center')
                ctx.textBaseline = 'top' if 'n' in anch else ('bottom' if 's' in anch else 'middle')
                lines = str(kw.get('text', '')).split('\n')
                lh = int(re.sub(r'[^\d]', '', _parse_font(kw.get('font')).get('fontSize', '14')) or 14) * 1.25
                for li, ln in enumerate(lines):
                    ctx.fillText(ln, c[0], c[1] + li * lh)
            elif k == 'image' and len(c) >= 2:
                img_obj = kw.get('image')
                if img_obj is not None and hasattr(img_obj, '_img'):
                    im = img_obj._img
                    if im.complete:
                        ctx.drawImage(im, c[0] - im.naturalWidth / 2, c[1] - im.naturalHeight / 2)
            ctx.restore()

# ─── Подмодуль tkinter.ttk ───────────────────────────────────────────────────
class _Combobox(Widget):
    def _create_el(self):
        sel = js.document.createElement('select')
        sel.className = 'edp-tk-entry'
        self._var = None
        def _chg(ev):
            if self._var is not None:
                self._var.set(sel.value)
        sel.addEventListener('change', _keep(_chg))
        return sel
    def _apply_opt(self, k, v):
        if k == 'values':
            self._el.innerHTML = ''
            for item in (v or []):
                opt = js.document.createElement('option')
                opt.value = str(item)
                opt.textContent = str(item)
                self._el.appendChild(opt)
        elif k == 'textvariable' and isinstance(v, Variable):
            self._var = v
            self._el.value = str(v.get())
        else:
            super()._apply_opt(k, v)
    def get(self): return str(self._el.value)
    def set(self, val):
        self._el.value = str(val)
        if self._var is not None: self._var.set(str(val))
    def current(self, idx=None):
        if idx is None: return int(self._el.selectedIndex)
        self._el.selectedIndex = int(idx)

class _Progressbar(Widget):
    def _create_el(self):
        pr = js.document.createElement('progress')
        pr.max = 100
        pr.value = 0
        pr.className = 'edp-tk-progress'
        return pr
    def _apply_opt(self, k, v):
        if k == 'maximum': self._el.max = float(v)
        elif k == 'value': self._el.value = float(v)
        elif k == 'length': self._el.style.width = f'{int(v)}px'
        else: super()._apply_opt(k, v)

class _Separator(Widget):
    def _create_el(self):
        hr = js.document.createElement('hr')
        hr.className = 'edp-tk-sep'
        return hr

class _Style:
    def theme_use(self, name=None): return name or 'clam'
    def theme_names(self): return ('clam', 'default')
    def configure(self, style, **kw): pass
    def map(self, style, **kw): pass

# ─── Подмодули messagebox / simpledialog / colorchooser / font ───────────────
def _showinfo(title='Информация', message='', **kw):
    js.window.edpTkModal('info', str(title), str(message))
    return 'ok'
def _showwarning(title='Предупреждение', message='', **kw):
    js.window.edpTkModal('warn', str(title), str(message))
    return 'ok'
def _showerror(title='Ошибка', message='', **kw):
    js.window.edpTkModal('error', str(title), str(message))
    return 'ok'
def _askyesno(title='Вопрос', message='', **kw):
    return bool(js.window.confirm(f'{title}\n\n{message}'))
def _askokcancel(title='Подтверждение', message='', **kw):
    return bool(js.window.confirm(f'{title}\n\n{message}'))

def _askstring(title, prompt, initialvalue='', **kw):
    res = js.window.prompt(f'{title}\n{prompt}', str(initialvalue or ''))
    return None if res is None else str(res)
def _askinteger(title, prompt, initialvalue='', **kw):
    s = _askstring(title, prompt, initialvalue)
    return None if s is None else int(s)
def _askfloat(title, prompt, initialvalue='', **kw):
    s = _askstring(title, prompt, initialvalue)
    return None if s is None else float(s)
def _askcolor(color='#2563eb', title='Цвет', **kw):
    s = _askstring(title, 'Введите HEX цвет (например #2563eb):', str(color or '#2563eb'))
    if not s: return (None, None)
    s = s.strip()
    if re.fullmatch(r'#[0-9a-fA-F]{6}', s):
        return ((int(s[1:3],16), int(s[3:5],16), int(s[5:7],16)), s)
    return ((37, 99, 235), s)

# Регистрация всех модулей tkinter.* в sys.modules
_tk_mod = types.ModuleType('tkinter')
for _n, _v in list(globals().items()):
    if not _n.startswith('_'):
        setattr(_tk_mod, _n, _v)

_ttk_mod = types.ModuleType('tkinter.ttk')
for _n, _v in [
    ('Frame', Frame), ('LabelFrame', LabelFrame), ('Label', Label), ('Button', Button),
    ('Entry', Entry), ('Checkbutton', Checkbutton), ('Radiobutton', Radiobutton),
    ('Scale', Scale), ('Combobox', _Combobox), ('Progressbar', _Progressbar),
    ('Separator', _Separator), ('Scrollbar', Scrollbar), ('Spinbox', Spinbox), ('Style', _Style),
]:
    setattr(_ttk_mod, _n, _v)

_mb_mod = types.ModuleType('tkinter.messagebox')
_mb_mod.showinfo = _showinfo
_mb_mod.showwarning = _showwarning
_mb_mod.showerror = _showerror
_mb_mod.askyesno = _askyesno
_mb_mod.askquestion = lambda t, m, **kw: 'yes' if _askyesno(t, m) else 'no'
_mb_mod.askokcancel = _askokcancel
_mb_mod.askretrycancel = _askokcancel

_sd_mod = types.ModuleType('tkinter.simpledialog')
_sd_mod.askstring = _askstring
_sd_mod.askinteger = _askinteger
_sd_mod.askfloat = _askfloat

_cc_mod = types.ModuleType('tkinter.colorchooser')
_cc_mod.askcolor = _askcolor

_fn_mod = types.ModuleType('tkinter.font')
_fn_mod.Font = _TkFont
_fn_mod.families = lambda: ('Arial', 'Segoe UI', 'Consolas', 'Courier New', 'Georgia')

_tk_mod.ttk = _ttk_mod
_tk_mod.messagebox = _mb_mod
_tk_mod.simpledialog = _sd_mod
_tk_mod.colorchooser = _cc_mod
_tk_mod.font = _fn_mod

sys.modules['tkinter'] = _tk_mod
sys.modules['Tkinter'] = _tk_mod
sys.modules['tkinter.ttk'] = _ttk_mod
sys.modules['tkinter.messagebox'] = _mb_mod
sys.modules['tkinter.simpledialog'] = _sd_mod
sys.modules['tkinter.colorchooser'] = _cc_mod
sys.modules['tkinter.font'] = _fn_mod
`;

export const TURTLE_SHIM_PY = String.raw`
import sys, types, math, js

class _TurtleEngine:
    def __init__(self):
        self.w = 640
        self.h = 460
        self.bgcolor = '#0f172a'
        self.title = 'Python Turtle'
        self.cmode = 1.0
        self.ops = []
        self.tracer_on = True
        self.turtles = []
        self.used = False

    def _ensure_used(self):
        self.used = True

    def fmt_color(self, args):
        if not args:
            return None
        if len(args) == 1 and isinstance(args[0], (tuple, list)):
            args = args[0]
        if len(args) == 1:
            return str(args[0])
        if len(args) >= 3:
            r, g, b = float(args[0]), float(args[1]), float(args[2])
            if self.cmode <= 1.0 and max(r, g, b) <= 1.0:
                r, g, b = r * 255.0, g * 255.0, b * 255.0
            return f'rgb({int(max(0,min(255,r)))},{int(max(0,min(255,g)))},{int(max(0,min(255,b)))})'
        return '#38bdf8'

    def flush(self):
        if not self.used:
            return
        import json
        payload = {
            'w': self.w,
            'h': self.h,
            'bg': self.bgcolor,
            'title': self.title,
            'instant': not self.tracer_on,
            'ops': self.ops,
        }
        js.window.edpRenderTurtle(json.dumps(payload))

_ENG = _TurtleEngine()

class Screen:
    def bgcolor(self, *args):
        _ENG._ensure_used()
        if args:
            _ENG.bgcolor = _ENG.fmt_color(args)
            _ENG.ops.append(['bg', _ENG.bgcolor])
        return _ENG.bgcolor
    def title(self, text=''):
        _ENG._ensure_used()
        _ENG.title = str(text)
    def setup(self, width=640, height=460, **kw):
        _ENG._ensure_used()
        if isinstance(width, (int, float)) and width > 1:
            _ENG.w = int(width)
        if isinstance(height, (int, float)) and height > 1:
            _ENG.h = int(height)
    def colormode(self, cmode=None):
        if cmode is not None:
            _ENG.cmode = float(cmode)
        return _ENG.cmode
    def tracer(self, n=None, delay=None):
        if n is not None:
            _ENG.tracer_on = bool(n)
    def update(self):
        _ENG.flush()
    def clear(self):
        _ENG.ops.clear()
    def reset(self):
        _ENG.ops.clear()
    def exitonclick(self):
        _ENG.flush()
    def mainloop(self):
        _ENG.flush()
    def done(self):
        _ENG.flush()
    def screensize(self, canvwidth=None, canvheight=None, bg=None):
        if canvwidth: _ENG.w = int(canvwidth)
        if canvheight: _ENG.h = int(canvheight)
        if bg: self.bgcolor(bg)
        return (_ENG.w, _ENG.h)

class Turtle:
    def __init__(self, shape='classic', **kw):
        _ENG._ensure_used()
        self._x = 0.0
        self._y = 0.0
        self._ang = 0.0
        self._down = True
        self._pencolor = '#38bdf8'
        self._fillcolor = '#38bdf8'
        self._size = 2.0
        self._speed = 6
        self._visible = True
        self._filling = False
        self._poly = []
        _ENG.turtles.append(self)

    def _move_to(self, nx, ny):
        x0, y0 = self._x, self._y
        self._x, self._y = float(nx), float(ny)
        if self._down:
            _ENG.ops.append(['line', round(x0, 2), round(y0, 2), round(self._x, 2), round(self._y, 2), self._pencolor, self._size, self._speed, round(self._ang, 2), self._visible])
        else:
            _ENG.ops.append(['move', round(self._x, 2), round(self._y, 2), round(self._ang, 2), self._visible])
        if self._filling:
            self._poly.append([round(self._x, 2), round(self._y, 2)])

    def forward(self, dist):
        rad = math.radians(self._ang)
        self._move_to(self._x + math.cos(rad) * float(dist), self._y + math.sin(rad) * float(dist))
    fd = forward

    def backward(self, dist):
        self.forward(-float(dist))
    bk = back = backward

    def left(self, angle):
        self._ang = (self._ang + float(angle)) % 360.0
    lt = left

    def right(self, angle):
        self._ang = (self._ang - float(angle)) % 360.0
    rt = right

    def goto(self, x, y=None):
        if y is None and isinstance(x, (tuple, list)):
            x, y = x[0], x[1]
        self._move_to(float(x), float(y))
    setpos = setposition = goto

    def setx(self, x): self._move_to(float(x), self._y)
    def sety(self, y): self._move_to(self._x, float(y))
    def setheading(self, to_angle): self._ang = float(to_angle) % 360.0
    seth = setheading
    def home(self):
        self._move_to(0.0, 0.0)
        self._ang = 0.0

    def circle(self, radius, extent=360.0, steps=None):
        r = float(radius)
        ext = float(extent)
        if steps is None:
            steps = max(12, min(90, int(abs(ext) / 360.0 * max(24, abs(r) * 0.9))))
        steps = max(1, int(steps))
        w = ext / steps
        l = 2.0 * abs(r) * math.sin(math.radians(abs(w) / 2.0))
        if r < 0:
            w = -w
        self.left(w / 2.0)
        for _ in range(steps):
            self.forward(l)
            self.left(w)
        self.right(w / 2.0)

    def dot(self, size=None, *color):
        sz = float(size) if size is not None else max(self._size + 4, 2 * self._size)
        col = _ENG.fmt_color(color) if color else self._pencolor
        _ENG.ops.append(['dot', round(self._x, 2), round(self._y, 2), sz, col])

    def penup(self): self._down = False
    pu = up = penup
    def pendown(self): self._down = True
    pd = down = pendown
    def isdown(self): return self._down

    def pensize(self, width=None):
        if width is not None: self._size = max(0.5, float(width))
        return self._size
    width = pensize

    def pencolor(self, *args):
        if args: self._pencolor = _ENG.fmt_color(args)
        return self._pencolor

    def fillcolor(self, *args):
        if args: self._fillcolor = _ENG.fmt_color(args)
        return self._fillcolor

    def color(self, *args):
        if len(args) == 2 and isinstance(args[0], str) and isinstance(args[1], str):
            self._pencolor, self._fillcolor = args[0], args[1]
        elif args:
            c = _ENG.fmt_color(args)
            self._pencolor = self._fillcolor = c
        return (self._pencolor, self._fillcolor)

    def begin_fill(self):
        self._filling = True
        self._poly = [[round(self._x, 2), round(self._y, 2)]]

    def end_fill(self):
        if self._filling and len(self._poly) >= 3:
            _ENG.ops.append(['fill', list(self._poly), self._fillcolor])
        self._filling = False
        self._poly = []

    def filling(self): return self._filling

    def speed(self, s=None):
        if s is not None:
            m = {'fastest': 0, 'fast': 10, 'normal': 6, 'slow': 3, 'slowest': 1}
            self._speed = m.get(str(s).lower(), int(s) if isinstance(s, (int, float)) else 6)
        return self._speed

    def hideturtle(self): self._visible = False
    ht = hideturtle
    def showturtle(self): self._visible = True
    st = showturtle
    def isvisible(self): return self._visible
    def shape(self, name=None): return name or 'classic'
    def shapesize(self, *a, **kw): pass
    def stamp(self):
        self.dot(max(8, self._size * 3), self._fillcolor)
    def clear(self):
        _ENG.ops.clear()
    def reset(self):
        self.clear()
        self._x = self._y = self._ang = 0.0
    def write(self, arg, move=False, align='left', font=('Arial', 14, 'normal')):
        fstr = f'{font[2] if len(font)>2 else "normal"} {font[1] if len(font)>1 else 14}px {font[0] if len(font)>0 else "Arial"}'
        _ENG.ops.append(['text', round(self._x, 2), round(self._y, 2), str(arg), self._pencolor, str(align), fstr])
    def pos(self): return (self._x, self._y)
    position = pos
    def xcor(self): return self._x
    def ycor(self): return self._y
    def heading(self): return self._ang
    def distance(self, x, y=None):
        if isinstance(x, Turtle): x, y = x._x, x._y
        elif y is None and isinstance(x, (tuple, list)): x, y = x[0], x[1]
        return math.hypot(float(x) - self._x, float(y) - self._y)
    def towards(self, x, y=None):
        if isinstance(x, Turtle): x, y = x._x, x._y
        elif y is None and isinstance(x, (tuple, list)): x, y = x[0], x[1]
        return math.degrees(math.atan2(float(y) - self._y, float(x) - self._x)) % 360.0

Pen = Turtle

_DEFAULT_T = None
_DEFAULT_S = Screen()

def _dt():
    global _DEFAULT_T
    if _DEFAULT_T is None:
        _DEFAULT_T = Turtle()
    return _DEFAULT_T

_turtle_mod = types.ModuleType('turtle')
_turtle_mod.Turtle = Turtle
_turtle_mod.Pen = Pen
_turtle_mod.Screen = lambda: _DEFAULT_S
_turtle_mod._flush = _ENG.flush

for _mname in (
    'forward', 'fd', 'backward', 'bk', 'back', 'left', 'lt', 'right', 'rt',
    'goto', 'setpos', 'setposition', 'setx', 'sety', 'setheading', 'seth', 'home',
    'circle', 'dot', 'penup', 'pu', 'up', 'pendown', 'pd', 'down', 'isdown',
    'pensize', 'width', 'pencolor', 'fillcolor', 'color', 'begin_fill', 'end_fill',
    'filling', 'speed', 'hideturtle', 'ht', 'showturtle', 'st', 'isvisible',
    'shape', 'shapesize', 'stamp', 'clear', 'reset', 'write', 'pos', 'position',
    'xcor', 'ycor', 'heading', 'distance', 'towards',
):
    setattr(_turtle_mod, _mname, (lambda name: (lambda *a, **kw: getattr(_dt(), name)(*a, **kw)))(_mname))

for _sname in ('bgcolor', 'title', 'setup', 'colormode', 'tracer', 'update', 'exitonclick', 'mainloop', 'done', 'screensize'):
    setattr(_turtle_mod, _sname, getattr(_DEFAULT_S, _sname))

sys.modules['turtle'] = _turtle_mod
`;

export const PYGAME_SHIM_PY = String.raw`
import sys, types, math, time, asyncio, js
from pyodide.ffi import create_proxy

_PG_PROXIES = []
def _pg_keep(fn):
    p = create_proxy(fn)
    _PG_PROXIES.append(p)
    return p

# Константы событий и клавиш Pygame
QUIT = 256
KEYDOWN = 768
KEYUP = 769
MOUSEMOTION = 1024
MOUSEBUTTONDOWN = 1025
MOUSEBUTTONUP = 1026
SRCALPHA = 65536
BLEND_RGB_ADD = 1

K_BACKSPACE = 8
K_TAB = 9
K_RETURN = 13
K_ESCAPE = 27
K_SPACE = 32
K_UP = 273
K_DOWN = 274
K_RIGHT = 275
K_LEFT = 276
K_LSHIFT = 304
K_RSHIFT = 303
K_LCTRL = 306
for _ch in 'abcdefghijklmnopqrstuvwxyz0123456789':
    globals()[f'K_{_ch}'] = ord(_ch)

_JS_KEY_MAP = {
    'ArrowUp': K_UP, 'ArrowDown': K_DOWN, 'ArrowLeft': K_LEFT, 'ArrowRight': K_RIGHT,
    ' ': K_SPACE, 'Enter': K_RETURN, 'Escape': K_ESCAPE, 'Backspace': K_BACKSPACE, 'Tab': K_TAB,
    'Shift': K_LSHIFT, 'Control': K_LCTRL,
}

def _js_to_pg_key(k):
    k = str(k or '')
    if k in _JS_KEY_MAP:
        return _JS_KEY_MAP[k]
    if len(k) == 1:
        return ord(k.lower())
    return 0

def _css_col(c):
    if isinstance(c, str):
        return c
    if isinstance(c, Color):
        return f'rgba({c.r},{c.g},{c.b},{c.a/255.0:.3f})'
    if isinstance(c, (tuple, list)):
        if len(c) >= 4:
            return f'rgba({int(c[0])},{int(c[1])},{int(c[2])},{float(c[3])/255.0:.3f})'
        if len(c) >= 3:
            return f'rgb({int(c[0])},{int(c[1])},{int(c[2])})'
    return '#ffffff'

class Color:
    def __init__(self, r, g=0, b=0, a=255):
        if isinstance(r, (tuple, list)):
            self.r, self.g, self.b = int(r[0]), int(r[1]), int(r[2])
            self.a = int(r[3]) if len(r) > 3 else 255
        else:
            self.r, self.g, self.b, self.a = int(r), int(g), int(b), int(a)
    def __iter__(self):
        return iter((self.r, self.g, self.b, self.a))

class Rect:
    def __init__(self, x, y=0, w=0, h=0):
        if isinstance(x, Rect):
            x, y, w, h = x.x, x.y, x.w, x.h
        elif isinstance(x, (tuple, list)):
            if len(x) == 4:
                x, y, w, h = x
            elif len(x) == 2 and isinstance(y, (tuple, list)):
                x, y, w, h = x[0], x[1], y[0], y[1]
        self.x, self.y, self.w, self.h = float(x), float(y), float(w), float(h)

    @property
    def width(self): return self.w
    @width.setter
    def width(self, v): self.w = float(v)
    @property
    def height(self): return self.h
    @height.setter
    def height(self, v): self.h = float(v)
    @property
    def left(self): return self.x
    @left.setter
    def left(self, v): self.x = float(v)
    @property
    def right(self): return self.x + self.w
    @right.setter
    def right(self, v): self.x = float(v) - self.w
    @property
    def top(self): return self.y
    @top.setter
    def top(self, v): self.y = float(v)
    @property
    def bottom(self): return self.y + self.h
    @bottom.setter
    def bottom(self, v): self.y = float(v) - self.h
    @property
    def centerx(self): return self.x + self.w / 2.0
    @centerx.setter
    def centerx(self, v): self.x = float(v) - self.w / 2.0
    @property
    def centery(self): return self.y + self.h / 2.0
    @centery.setter
    def centery(self, v): self.y = float(v) - self.h / 2.0
    @property
    def center(self): return (self.centerx, self.centery)
    @center.setter
    def center(self, v): self.centerx, self.centery = v[0], v[1]
    @property
    def topleft(self): return (self.x, self.y)
    @topleft.setter
    def topleft(self, v): self.x, self.y = float(v[0]), float(v[1])
    @property
    def size(self): return (self.w, self.h)

    def copy(self): return Rect(self.x, self.y, self.w, self.h)
    def move(self, dx, dy): return Rect(self.x + dx, self.y + dy, self.w, self.h)
    def move_ip(self, dx, dy): self.x += dx; self.y += dy
    def inflate(self, dx, dy): return Rect(self.x - dx/2, self.y - dy/2, self.w + dx, self.h + dy)
    def colliderect(self, other):
        o = other if isinstance(other, Rect) else Rect(other)
        return not (self.right <= o.left or self.left >= o.right or self.bottom <= o.top or self.top >= o.bottom)
    def collidepoint(self, x, y=None):
        if y is None and isinstance(x, (tuple, list)): x, y = x[0], x[1]
        return self.left <= x <= self.right and self.top <= y <= self.bottom
    def __iter__(self): return iter((self.x, self.y, self.w, self.h))

class Surface:
    def __init__(self, size, flags=0, _canvas=None):
        w, h = int(size[0]), int(size[1])
        self._canvas = _canvas or js.document.createElement('canvas')
        self._canvas.width = max(1, w)
        self._canvas.height = max(1, h)
        self._ctx = self._canvas.getContext('2d')
        self._alpha = 255
    def get_width(self): return int(self._canvas.width)
    def get_height(self): return int(self._canvas.height)
    def get_size(self): return (self.get_width(), self.get_height())
    def get_rect(self, **kw):
        r = Rect(0, 0, self.get_width(), self.get_height())
        for k, v in kw.items():
            setattr(r, k, v)
        return r
    def set_alpha(self, a): self._alpha = 255 if a is None else int(a)
    def convert(self): return self
    def convert_alpha(self): return self
    def fill(self, color, rect=None):
        ctx = self._ctx
        ctx.fillStyle = _css_col(color)
        if rect is None:
            ctx.fillRect(0, 0, self._canvas.width, self._canvas.height)
        else:
            r = rect if isinstance(rect, Rect) else Rect(rect)
            ctx.fillRect(r.x, r.y, r.w, r.h)
    def blit(self, source, dest, area=None, special_flags=0):
        x, y = (dest.x, dest.y) if isinstance(dest, Rect) else (dest[0], dest[1])
        ctx = self._ctx
        ctx.save()
        if self._alpha < 255 or getattr(source, '_alpha', 255) < 255:
            ctx.globalAlpha = getattr(source, '_alpha', 255) / 255.0
        if special_flags == BLEND_RGB_ADD:
            ctx.globalCompositeOperation = 'lighter'
        ctx.drawImage(source._canvas, float(x), float(y))
        ctx.restore()
        return Rect(x, y, source.get_width(), source.get_height())

class _PGEvent:
    def __init__(self, etype, **kw):
        self.type = etype
        for k, v in kw.items():
            setattr(self, k, v)

class _KeyState:
    def __init__(self, d): self._d = d
    def __getitem__(self, k): return bool(self._d.get(k, False))

_PG_STATE = {
    'screen': None,
    'canvas': None,
    'events': [],
    'keys': {},
    'mouse_pos': (0, 0),
    'mouse_btn': [False, False, False],
    't0': time.perf_counter(),
    'running': True,
    'bound': False,
}

def _pg_bind_inputs(cv):
    if _PG_STATE['bound']:
        return
    _PG_STATE['bound'] = True
    def on_kd(ev):
        kc = _js_to_pg_key(ev.key)
        if kc in (K_UP, K_DOWN, K_LEFT, K_RIGHT, K_SPACE):
            ev.preventDefault()
        _PG_STATE['keys'][kc] = True
        _PG_STATE['events'].append(_PGEvent(KEYDOWN, key=kc, unicode=str(ev.key) if len(str(ev.key)) == 1 else ''))
    def on_ku(ev):
        kc = _js_to_pg_key(ev.key)
        _PG_STATE['keys'][kc] = False
        _PG_STATE['events'].append(_PGEvent(KEYUP, key=kc))
    def on_mm(ev):
        rect = cv.getBoundingClientRect()
        sx = cv.width / max(1, rect.width)
        sy = cv.height / max(1, rect.height)
        pos = (int((ev.clientX - rect.left) * sx), int((ev.clientY - rect.top) * sy))
        _PG_STATE['mouse_pos'] = pos
        _PG_STATE['events'].append(_PGEvent(MOUSEMOTION, pos=pos))
    def on_md(ev):
        cv.focus()
        on_mm(ev)
        btn = min(3, max(1, int(ev.button) + 1))
        _PG_STATE['mouse_btn'][btn - 1] = True
        _PG_STATE['events'].append(_PGEvent(MOUSEBUTTONDOWN, pos=_PG_STATE['mouse_pos'], button=btn))
    def on_mu(ev):
        btn = min(3, max(1, int(ev.button) + 1))
        _PG_STATE['mouse_btn'][btn - 1] = False
        _PG_STATE['events'].append(_PGEvent(MOUSEBUTTONUP, pos=_PG_STATE['mouse_pos'], button=btn))
    js.window.addEventListener('keydown', _pg_keep(on_kd))
    js.window.addEventListener('keyup', _pg_keep(on_ku))
    cv.addEventListener('pointermove', _pg_keep(on_mm))
    cv.addEventListener('pointerdown', _pg_keep(on_md))
    cv.addEventListener('pointerup', _pg_keep(on_mu))

def _set_mode(size=(640, 480), flags=0):
    w, h = int(size[0]), int(size[1])
    cv = js.window.edpEnsurePygameCanvas(w, h)
    _PG_STATE['canvas'] = cv
    _PG_STATE['screen'] = Surface((w, h), _canvas=cv)
    _PG_STATE['running'] = True
    _pg_bind_inputs(cv)
    js.window.edpSetStatus('Pygame активен — кликните по окну для управления с клавиатуры')
    return _PG_STATE['screen']

class _Clock:
    def __init__(self):
        self._last = time.perf_counter()
    def tick(self, fps=60):
        now = time.perf_counter()
        dt = (now - self._last) * 1000.0
        self._last = now
        return int(dt)
    async def _async_tick(self, fps=60):
        target = 1.0 / max(1, float(fps or 60))
        await asyncio.sleep(target)
        return self.tick(fps)

class _FontObj:
    def __init__(self, name='Arial', size=20, bold=False, italic=False):
        self._font = f'{"italic " if italic else ""}{"700 " if bold else "400 "}{int(size)}px {name or "sans-serif"}, sans-serif'
        self._size = int(size)
    def render(self, text, antialias, color, background=None):
        tmp = js.document.createElement('canvas')
        ctx = tmp.getContext('2d')
        ctx.font = self._font
        w = max(2, int(math.ceil(ctx.measureText(str(text)).width)) + 4)
        h = max(2, int(self._size * 1.3))
        surf = Surface((w, h))
        sc = surf._ctx
        if background is not None:
            sc.fillStyle = _css_col(background)
            sc.fillRect(0, 0, w, h)
        sc.font = self._font
        sc.fillStyle = _css_col(color)
        sc.textBaseline = 'top'
        sc.fillText(str(text), 2, 2)
        return surf

def _draw_rect(surf, color, rect, width=0, border_radius=0):
    r = rect if isinstance(rect, Rect) else Rect(rect)
    ctx = surf._ctx
    ctx.save()
    if border_radius > 0 and hasattr(ctx, 'roundRect'):
        ctx.beginPath()
        ctx.roundRect(r.x, r.y, r.w, r.h, border_radius)
        if width == 0:
            ctx.fillStyle = _css_col(color); ctx.fill()
        else:
            ctx.lineWidth = width; ctx.strokeStyle = _css_col(color); ctx.stroke()
    else:
        if width == 0:
            ctx.fillStyle = _css_col(color); ctx.fillRect(r.x, r.y, r.w, r.h)
        else:
            ctx.lineWidth = width; ctx.strokeStyle = _css_col(color); ctx.strokeRect(r.x, r.y, r.w, r.h)
    ctx.restore()
    return r

def _draw_circle(surf, color, center, radius, width=0):
    ctx = surf._ctx
    ctx.save()
    ctx.beginPath()
    ctx.arc(float(center[0]), float(center[1]), max(0.5, float(radius)), 0, math.tau)
    if width == 0:
        ctx.fillStyle = _css_col(color); ctx.fill()
    else:
        ctx.lineWidth = width; ctx.strokeStyle = _css_col(color); ctx.stroke()
    ctx.restore()
    return Rect(center[0] - radius, center[1] - radius, radius * 2, radius * 2)

def _draw_line(surf, color, start_pos, end_pos, width=1):
    ctx = surf._ctx
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(float(start_pos[0]), float(start_pos[1]))
    ctx.lineTo(float(end_pos[0]), float(end_pos[1]))
    ctx.strokeStyle = _css_col(color)
    ctx.lineWidth = max(1, float(width))
    ctx.lineCap = 'round'
    ctx.stroke()
    ctx.restore()

def _draw_polygon(surf, color, points, width=0):
    if not points: return
    ctx = surf._ctx
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(float(points[0][0]), float(points[0][1]))
    for p in points[1:]:
        ctx.lineTo(float(p[0]), float(p[1]))
    ctx.closePath()
    if width == 0:
        ctx.fillStyle = _css_col(color); ctx.fill()
    else:
        ctx.lineWidth = width; ctx.strokeStyle = _css_col(color); ctx.stroke()
    ctx.restore()

def _draw_ellipse(surf, color, rect, width=0):
    r = rect if isinstance(rect, Rect) else Rect(rect)
    ctx = surf._ctx
    ctx.save()
    ctx.beginPath()
    ctx.ellipse(r.centerx, r.centery, max(0.5, r.w/2), max(0.5, r.h/2), 0, 0, math.tau)
    if width == 0:
        ctx.fillStyle = _css_col(color); ctx.fill()
    else:
        ctx.lineWidth = width; ctx.strokeStyle = _css_col(color); ctx.stroke()
    ctx.restore()

def _transform_smoothscale(surf, size, dest=None):
    dst = dest or Surface(size)
    dst._ctx.clearRect(0, 0, dst.get_width(), dst.get_height())
    dst._ctx.drawImage(surf._canvas, 0, 0, dst.get_width(), dst.get_height())
    return dst

_pg = types.ModuleType('pygame')
for _n, _v in list(globals().items()):
    if _n.startswith('K_') or _n in ('QUIT', 'KEYDOWN', 'KEYUP', 'MOUSEMOTION', 'MOUSEBUTTONDOWN', 'MOUSEBUTTONUP', 'SRCALPHA', 'BLEND_RGB_ADD', 'Color', 'Rect', 'Surface'):
        setattr(_pg, _n, _v)
_pg.init = lambda: (6, 0)
_pg.quit = lambda: _PG_STATE.update({'running': False})

_pg_disp = types.ModuleType('pygame.display')
_pg_disp.set_mode = _set_mode
_pg_disp.set_caption = lambda title: js.window.edpSetPygameTitle(str(title))
_pg_disp.flip = lambda: None
_pg_disp.update = lambda *a: None
_pg_disp.get_surface = lambda: _PG_STATE['screen']

_pg_draw = types.ModuleType('pygame.draw')
_pg_draw.rect = _draw_rect
_pg_draw.circle = _draw_circle
_pg_draw.line = _draw_line
_pg_draw.lines = lambda s, c, closed, pts, w=1: [_draw_line(s, c, pts[i], pts[i+1], w) for i in range(len(pts)-1)]
_pg_draw.polygon = _draw_polygon
_pg_draw.ellipse = _draw_ellipse

_pg_evt = types.ModuleType('pygame.event')
def _evt_get():
    ev = list(_PG_STATE['events'])
    _PG_STATE['events'].clear()
    return ev
_pg_evt.get = _evt_get
_pg_evt.pump = lambda: None

_pg_key = types.ModuleType('pygame.key')
_pg_key.get_pressed = lambda: _KeyState(_PG_STATE['keys'])

_pg_mouse = types.ModuleType('pygame.mouse')
_pg_mouse.get_pos = lambda: _PG_STATE['mouse_pos']
_pg_mouse.get_pressed = lambda: tuple(_PG_STATE['mouse_btn'])

_pg_time = types.ModuleType('pygame.time')
_pg_time.Clock = _Clock
_pg_time.get_ticks = lambda: int((time.perf_counter() - _PG_STATE['t0']) * 1000)
_pg_time.delay = lambda ms: None
_pg_time.wait = lambda ms: None

_pg_font = types.ModuleType('pygame.font')
_pg_font.init = lambda: None
_pg_font.SysFont = lambda name, size, bold=False, italic=False: _FontObj(name, size, bold, italic)
_pg_font.Font = lambda path, size: _FontObj('Arial', size)

_pg_tr = types.ModuleType('pygame.transform')
_pg_tr.scale = _transform_smoothscale
_pg_tr.smoothscale = _transform_smoothscale

_pg.display = _pg_disp
_pg.draw = _pg_draw
_pg.event = _pg_evt
_pg.key = _pg_key
_pg.mouse = _pg_mouse
_pg.time = _pg_time
_pg.font = _pg_font
_pg.transform = _pg_tr

_pg_locals = types.ModuleType('pygame.locals')
for _n, _v in list(globals().items()):
    if _n.startswith('K_') or _n in ('QUIT', 'KEYDOWN', 'KEYUP', 'MOUSEMOTION', 'MOUSEBUTTONDOWN', 'MOUSEBUTTONUP', 'SRCALPHA', 'BLEND_RGB_ADD'):
        setattr(_pg_locals, _n, _v)
_pg.locals = _pg_locals

sys.modules['pygame'] = _pg
sys.modules['pygame.locals'] = _pg_locals
sys.modules['pygame.display'] = _pg_disp
sys.modules['pygame.draw'] = _pg_draw
sys.modules['pygame.event'] = _pg_evt
sys.modules['pygame.key'] = _pg_key
sys.modules['pygame.mouse'] = _pg_mouse
sys.modules['pygame.time'] = _pg_time
sys.modules['pygame.font'] = _pg_font
sys.modules['pygame.transform'] = _pg_tr
`;

export const MEDIA_HOOKS_PY = String.raw`
import io, base64, js

def __edp_install_plot_and_image_hooks():
    # Хук для matplotlib.pyplot.show() -> отправляет PNG-графики в Preview
    try:
        import matplotlib
        matplotlib.use('AGG')
        import matplotlib.pyplot as plt
        def _edp_show(*args, **kwargs):
            for fnum in list(plt.get_fignums()):
                fig = plt.figure(fnum)
                buf = io.BytesIO()
                fig.savefig(buf, format='png', dpi=140, bbox_inches='tight', facecolor=fig.get_facecolor())
                b64 = base64.b64encode(buf.getvalue()).decode('ascii')
                js.window.edpShowImage(f'data:image/png;base64,{b64}', f'График Matplotlib #{fnum}')
            plt.close('all')
        plt.show = _edp_show
    except Exception:
        pass

    # Хук для PIL.Image.show() -> отправляет картинку в Preview
    try:
        from PIL import Image
        def _edp_pil_show(self, title=None):
            buf = io.BytesIO()
            self.save(buf, format='PNG')
            b64 = base64.b64encode(buf.getvalue()).decode('ascii')
            js.window.edpShowImage(f'data:image/png;base64,{b64}', str(title or 'Изображение Pillow (PIL)'))
        Image.Image.show = _edp_pil_show
    except Exception:
        pass
`;
