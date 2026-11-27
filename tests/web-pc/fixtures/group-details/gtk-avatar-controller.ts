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

def dialog():
    parent, returned, children, count = word(), word(), ref(word)(), c.c_uint()
    assert tree(display, root, c.byref(returned), c.byref(parent), c.byref(children), c.byref(count))
    try:
        for win in children[:count.value]:
            name=string()
            if title(display,win,c.byref(name)) and name:
                try:
                    if name.value in (b'Open File',b'Open Files'):
                        info = WindowAttributes()
                        if attributes(display,win,c.byref(info)) and info.map_state == IsViewable:
                            return win, name.value.decode()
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

def signature():
    # The private X server has a fixed 1280x960 viewport/GTK theme.
    # Compare only the painted filename glyphs inside the selected row.
    pix=capture(screen,176,60,230,130)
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
    motion(display,-1,300,83,0);button(display,1,1,0);button(display,1,0,0);sync(display,0)
    time.sleep(.12)
    key(which)
    return signature()

command=sys.argv[1]
if command=='first' or command=='last':
    print(select('Home' if command=='first' else 'End'))
elif command=='visible':
    _,name=wait_dialog(True)
    print(name)
elif command=='open' or command=='cancel':
    win,_=wait_dialog(True)
    if command=='open':
        geometry=bind(x,'XGetGeometry',integer,ptr,word,ref(word),ref(integer),ref(integer),ref(c.c_uint),ref(c.c_uint),ref(c.c_uint),ref(c.c_uint))
        returned=word(); left=integer(); top=integer(); width=c.c_uint(); height=c.c_uint(); border=c.c_uint(); depth=c.c_uint()
        assert geometry(display,win,c.byref(returned),c.byref(left),c.byref(top),c.byref(width),c.byref(height),c.byref(border),c.byref(depth))
        motion(display,-1,left.value+width.value-45,top.value+height.value-24,0);button(display,1,1,0);button(display,1,0,0);sync(display,0)
    else:
        focus(display,win,2,0);sync(display,0)
        key('Escape')
    wait_dialog(False)
elif command=='dismiss':
    current=dialog()
    if current:
        focus(display,current[0],2,0);sync(display,0)
        key('Escape')
        wait_dialog(False)
else: raise ValueError('Unknown native dialog command')
`;
