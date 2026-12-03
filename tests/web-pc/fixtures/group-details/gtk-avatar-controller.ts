export const gtkController = String.raw`import ctypes as c
from ctypes.util import find_library
import hashlib, os, sys, time

def bind(lib, name, result, *arguments):
    fun = getattr(lib, name)
    fun.restype = result
    fun.argtypes = arguments
    return fun

ptr = c.c_void_p
word = c.c_ulong
integer = c.c_int
string = c.c_char_p
ref = c.POINTER
x = c.CDLL(find_library('X11'))
keys = c.CDLL(find_library('Xtst'))
gtk = c.CDLL(find_library('gtk-3'))
gdk = c.CDLL(find_library('gdk-3'))
pixels = c.CDLL(find_library('gdk_pixbuf-2.0'))
obj = c.CDLL(find_library('gobject-2.0'))
display = bind(x, 'XOpenDisplay', ptr, string)(os.environ['DISPLAY'].encode())
assert display and os.environ.get('R7_NATIVE_DISPLAY') == os.environ['DISPLAY']
root = bind(x, 'XDefaultRootWindow', word, ptr)(display)
tree = bind(x, 'XQueryTree', integer, ptr, word, ref(word), ref(word), ref(ref(word)), ref(c.c_uint))
title = bind(x, 'XFetchName', integer, ptr, word, ref(string))

class WindowAttributes(c.Structure):
    _fields_ = [(name, integer) for name in ('x', 'y', 'width', 'height', 'border_width', 'depth')] + [
        ('visual', ptr), ('root', word), ('window_class', integer), ('bit_gravity', integer),
        ('win_gravity', integer), ('backing_store', integer), ('backing_planes', word),
        ('backing_pixel', word), ('save_under', integer), ('colormap', word), ('map_installed', integer),
        ('map_state', integer), ('all_event_masks', c.c_long), ('your_event_mask', c.c_long),
        ('do_not_propagate_mask', c.c_long), ('override_redirect', integer), ('screen', ptr),
    ]

attributes = bind(x, 'XGetWindowAttributes', integer, ptr, word, ref(WindowAttributes))
IsViewable = 2
free = bind(x, 'XFree', integer, ptr)
sync = bind(x, 'XSync', integer, ptr, integer)
focus = bind(x, 'XSetInputFocus', integer, ptr, word, integer, word)
raise_window = bind(x, 'XRaiseWindow', integer, ptr, word)
keycode = bind(x, 'XKeysymToKeycode', c.c_uint, ptr, word)
keysym = bind(x, 'XStringToKeysym', word, string)
fake_key = bind(keys, 'XTestFakeKeyEvent', integer, ptr, c.c_uint, integer, word)
motion = bind(keys, 'XTestFakeMotionEvent', integer, ptr, integer, integer, integer, word)
button = bind(keys, 'XTestFakeButtonEvent', integer, ptr, c.c_uint, integer, word)
assert bind(gtk, 'gtk_init_check', integer, ptr, ptr)(None, None)
screen = bind(gdk, 'gdk_get_default_root_window', ptr)()
capture = bind(gdk, 'gdk_pixbuf_get_from_window', ptr, ptr, integer, integer, integer, integer)
stride = bind(pixels, 'gdk_pixbuf_get_rowstride', integer, ptr)
channels = bind(pixels, 'gdk_pixbuf_get_n_channels', integer, ptr)
data = bind(pixels, 'gdk_pixbuf_get_pixels', ptr, ptr)
unref = bind(obj, 'g_object_unref', None, ptr)

atom = bind(x, 'XInternAtom', word, ptr, string, integer)
property_value = bind(x, 'XGetWindowProperty', integer, ptr, word, word, c.c_long, c.c_long,
                      integer, word, ref(word), ref(integer), ref(word), ref(word), ref(ptr))
owner = int(os.environ['R7_NATIVE_OWNER'])
gtk4 = os.environ.get('R7_NATIVE_GTK') == '4'

def prop(win, name):
    kind, fmt, count, remaining, value = word(), integer(), word(), word(), ptr()
    key = atom(display, name.encode(), 0)
    if property_value(display, win, key, 0, 128, 0, 0, c.byref(kind), c.byref(fmt),
                      c.byref(count), c.byref(remaining), c.byref(value)) != 0:
        return None
    try:
        if not value or not count.value: return None
        if fmt.value == 8: return c.string_at(value, count.value)
        if fmt.value == 32: return c.cast(value, ref(word))[0]
    finally:
        if value: free(value)

def dialog():
    parent, returned, children, count = word(), word(), ref(word)(), c.c_uint()
    assert tree(display, root, c.byref(returned), c.byref(parent), c.byref(children), c.byref(count))
    try:
        for win in children[:count.value]:
            if not gtk4 and prop(win, 'WM_WINDOW_ROLE') != b'GtkFileChooserDialog': continue
            if prop(win, '_NET_WM_WINDOW_TYPE') != atom(display,b'_NET_WM_WINDOW_TYPE_DIALOG',0): continue
            parent_win = prop(win, 'WM_TRANSIENT_FOR')
            if not parent_win or prop(win, '_NET_WM_PID') != owner or prop(parent_win, '_NET_WM_PID') != owner: continue
            if gtk4:
                # GTK4 no longer sets WM_WINDOW_ROLE. The verified MiniBrowser owns both windows.
                if prop(win, 'WM_CLASS') != b'MiniBrowser\x00MiniBrowser\x00': continue
                if prop(win, '_NET_WM_NAME') not in (b'Select File', b'Select Files'): continue
                if prop(parent_win, '_NET_WM_WINDOW_TYPE') != atom(display,b'_NET_WM_WINDOW_TYPE_NORMAL',0): continue
            info = WindowAttributes()
            if not attributes(display,win,c.byref(info)) or info.map_state != IsViewable: continue
            # These actions use the Adwaita scale-1 list and bottom action area.
            if info.width < 440 or info.height < 270: continue
            # Firefox's legacy WM_NAME can be COMPOUND_TEXT for Cyrillic page titles.
            # EWMH exposes the same owned window's title as UTF-8.
            utf8_name = prop(win, '_NET_WM_NAME')
            if isinstance(utf8_name, bytes) and utf8_name:
                return win, utf8_name.decode('utf-8', errors='replace')
            name = string()
            if title(display, win, c.byref(name)) and name:
                try: return win, name.value.decode('utf-8', errors='replace')
                finally: free(name)
    finally:
        if children: free(children)
    return None

def wait_dialog(opened):
    until=time.monotonic()+7
    while time.monotonic()<until:
        win=dialog()
        if bool(win)==opened: return win
        time.sleep(.08)
    raise RuntimeError('Native dialog state did not change')

def key(name):
    code=keycode(display,keysym(name.encode()))
    assert code
    fake_key(display,code,1,0);fake_key(display,code,0,0);sync(display,0)
    time.sleep(.12)

def signature(bounds):
    # The private X server has a fixed 1280x960 viewport/GTK theme.
    # Compare only the painted filename glyphs inside the selected row.
    pix=capture(screen,bounds.x+176,bounds.y+60,230,130)
    assert pix
    try:
        line=stride(pix); n=channels(pix); rgb=c.string_at(data(pix),line*130)
        rows=[]
        for y in range(130):
            offset=y*line+215*n
            r,g,b=rgb[offset:offset+3]
            if not (b>130 and b>r+55 and g>r+25):continue
            mask=bytes(int(min(rgb[y*line+i*n:y*line+i*n+3])>170) for i in range(160))
            if any(mask):rows.append(mask)
        assert len(rows)>=5,'No highlighted native filename'
        return hashlib.sha256(b''.join(rows)).hexdigest()
    finally: unref(pix)

def select(which):
    win,_=wait_dialog(True)
    raise_window(display,win);focus(display,win,2,0);sync(display,0);time.sleep(.25)
    bounds = WindowAttributes()
    assert attributes(display,win,c.byref(bounds))
    motion(display,-1,bounds.x+300,bounds.y+83,0);button(display,1,1,0);button(display,1,0,0);sync(display,0)
    time.sleep(.12)
    key(which)
    return signature(bounds)

command=sys.argv[1]
if command=='first' or command=='last':
    print(select('Home' if command=='first' else 'End'))
elif command=='folder':
    win,_=wait_dialog(True)
    raise_window(display,win);focus(display,win,2,0);sync(display,0)
    alt=keycode(display,keysym(b'Alt_L'))
    fake_key(display,alt,1,0);key('1');fake_key(display,alt,0,0);sync(display,0)
elif command=='visible':
    _,name=wait_dialog(True)
    print(name)
elif command=='open' or command=='cancel':
    win,_=wait_dialog(True)
    bounds = WindowAttributes()
    assert attributes(display,win,c.byref(bounds)) and bounds.map_state == IsViewable
    # Adwaita at scale 1 places Cancel immediately to the left of Open in the bottom action area.
    from_right = 45 if command=='open' else (106 if gtk4 else 138)
    raise_window(display,win)
    motion(display,-1,bounds.x+bounds.width-from_right,bounds.y+bounds.height-24,0)
    button(display,1,1,0)
    button(display,1,0,0)
    sync(display,0)
    wait_dialog(False)
elif command=='dismiss':
    current=dialog()
    if current:
        focus(display,current[0],2,0);sync(display,0)
        key('Escape')
        wait_dialog(False)
else: raise ValueError('Unknown native dialog command')
`;
