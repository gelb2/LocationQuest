#ifndef LQSharedHost_h
#define LQSharedHost_h

#ifdef __OBJC__
#include <stdbool.h>
#include <stddef.h>

@class UIViewController, WKWebView;

#ifdef __cplusplus
extern "C" {
#endif

// Call on the main thread.
void lq_open_home(WKWebView *page);
void lq_loading(WKWebView *page, bool show);
void lq_show_retry(WKWebView *page, bool show);
void lq_check_view(WKWebView *page, UIViewController *host, char *buffer, size_t size);

#ifdef __cplusplus
}
#endif
#endif

#endif
