// The Apple source reader owns a WKWebView without the game's schemes, scripts or data store.
// See WEB-ARCHITECTURE-CANON.md, 행사와 명소의 원문.
#import <TargetConditionals.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>
#if TARGET_OS_IPHONE
#import <UIKit/UIKit.h>
#else
#import <AppKit/AppKit.h>
#endif

enum {
    ReaderOK = 1, ReaderLoading = 2, ReaderBack = 4, ReaderForward = 8, ReaderFailed = 16,
};

static NSURL *ReaderURL(const char *text) {
    return text ? [NSURL URLWithString:[NSString stringWithUTF8String:text]] : nil;
}

static BOOL Secure(NSURL *url) {
    return [url.scheme.lowercaseString isEqualToString:@"https"] &&
        url.host.length && !url.user && !url.password && !url.port;
}

static BOOL WebAddress(NSURL *url) {
    NSString *scheme = url.scheme.lowercaseString;
    return ([scheme isEqualToString:@"https"] || [scheme isEqualToString:@"http"]) &&
        url.host.length && !url.user && !url.password && !url.port;
}

@interface LQSourceSession : NSObject <WKNavigationDelegate, WKUIDelegate>
@property(nonatomic, strong) WKWebView *page;
@property(nonatomic, copy) NSString *host;
@property(nonatomic, copy) NSString *token;
@property(nonatomic) BOOL failed;
@end

@implementation LQSourceSession

- (void)webView:(WKWebView *)webView
    decidePolicyForNavigationAction:(WKNavigationAction *)action
    decisionHandler:(void (^)(WKNavigationActionPolicy))decisionHandler {
    NSURL *url = action.request.URL;
    BOOL same = [url.host.lowercaseString isEqualToString:self.host];
    BOOL link = action.targetFrame && Secure(url) && !action.shouldPerformDownload &&
        (!action.targetFrame.mainFrame || same);
    if (!link && action.targetFrame.mainFrame && webView.isLoading && !webView.backForwardList.currentItem) {
        self.failed = YES;
    }
    decisionHandler(link ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}

- (void)webView:(WKWebView *)webView
    decidePolicyForNavigationResponse:(WKNavigationResponse *)response
    decisionHandler:(void (^)(WKNavigationResponsePolicy))decisionHandler {
    NSHTTPURLResponse *http = [response.response isKindOfClass:NSHTTPURLResponse.class]
        ? (NSHTTPURLResponse *)response.response : nil;
    BOOL show = response.canShowMIMEType && (!response.forMainFrame || !http || http.statusCode < 400);
    if (!show && response.forMainFrame) self.failed = YES;
    decisionHandler(show ? WKNavigationResponsePolicyAllow : WKNavigationResponsePolicyCancel);
}

- (void)webView:(WKWebView *)webView didFailProvisionalNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    if (error.code != NSURLErrorCancelled) self.failed = YES;
}
- (void)webView:(WKWebView *)webView didFailNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    if (error.code != NSURLErrorCancelled) self.failed = YES;
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)webView {
    self.failed = YES;
}
- (WKWebView *)webView:(WKWebView *)webView createWebViewWithConfiguration:(WKWebViewConfiguration *)configuration
    forNavigationAction:(WKNavigationAction *)action windowFeatures:(WKWindowFeatures *)features {
    return nil;
}
- (void)webView:(WKWebView *)webView requestMediaCapturePermissionForOrigin:(WKSecurityOrigin *)origin
    initiatedByFrame:(WKFrameInfo *)frame type:(WKMediaCaptureType)type
    decisionHandler:(void (^)(WKPermissionDecision))decisionHandler {
    decisionHandler(WKPermissionDecisionDeny);
}
@end

static const char ReaderAssociation = 0;

static void SetFrame(WKWebView *host, WKWebView *page, const double *frame) {
    if (!frame || frame[4] <= 0 || frame[5] <= 0) return;
    CGRect bounds = host.bounds;
    CGFloat x = frame[0] * bounds.size.width / frame[4];
    CGFloat y = frame[1] * bounds.size.height / frame[5];
    CGFloat width = frame[2] * bounds.size.width / frame[4];
    CGFloat height = frame[3] * bounds.size.height / frame[5];
#if !TARGET_OS_IPHONE
    if (!host.isFlipped) y = bounds.size.height - y - height;
#endif
    page.frame = CGRectIntersection(bounds, CGRectMake(x, y, width, height));
}

static void Remove(WKWebView *host, LQSourceSession *session) {
    if (!session) return;
    [session.page stopLoading];
    session.page.navigationDelegate = nil;
    session.page.UIDelegate = nil;
    [session.page removeFromSuperview];
    objc_setAssociatedObject(host, &ReaderAssociation, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
#if !TARGET_OS_IPHONE
    [host.window makeFirstResponder:host];
#endif
}

static BOOL External(WKWebView *host, NSURL *url) {
    if (!WebAddress(url)) return NO;
#if TARGET_OS_IPHONE
    UIWindowScene *scene = host.window.windowScene;
    if (scene) {
        [scene openURL:url options:nil completionHandler:nil];
    } else {
        [UIApplication.sharedApplication openURL:url options:@{} completionHandler:nil];
    }
    return YES;
#else
    (void)host;
    return [NSWorkspace.sharedWorkspace openURL:url];
#endif
}

static BOOL Share(WKWebView *host, NSURL *url) {
    if (!WebAddress(url) || !host.window) return NO;
#if TARGET_OS_IPHONE
    UIResponder *responder = host;
    while (responder && ![responder isKindOfClass:UIViewController.class]) responder = responder.nextResponder;
    UIViewController *controller = [responder isKindOfClass:UIViewController.class]
        ? (UIViewController *)responder : host.window.rootViewController;
    if (!controller || controller.presentedViewController) return NO;
    UIActivityViewController *sheet = [[UIActivityViewController alloc] initWithActivityItems:@[url] applicationActivities:nil];
    if (sheet.popoverPresentationController) {
        sheet.popoverPresentationController.sourceView = host;
        sheet.popoverPresentationController.sourceRect = CGRectMake(CGRectGetMidX(host.bounds), CGRectGetMaxY(host.bounds) - 55, 1, 1);
    }
    [controller presentViewController:sheet animated:YES completion:nil];
#else
    NSSharingServicePicker *picker = [[NSSharingServicePicker alloc] initWithItems:@[url]];
    NSRect anchor = NSMakeRect(NSMidX(host.bounds), host.isFlipped ? NSMaxY(host.bounds) - 55 : NSMinY(host.bounds) + 55, 1, 1);
    [picker showRelativeToRect:anchor ofView:host preferredEdge:NSMinYEdge];
#endif
    return YES;
}

extern "C" int lq_source_reader(void *view, const char *operation, const char *sessionToken,
                                 const char *original, const char *share, const double *frame) {
    @autoreleasepool {
        WKWebView *host = (__bridge WKWebView *)view;
        NSString *op = [NSString stringWithUTF8String:operation];
        NSString *token = [NSString stringWithUTF8String:sessionToken];
        if ([op isEqualToString:@"external"]) return External(host, ReaderURL(original));
        if ([op isEqualToString:@"line"]) return External(host, ReaderURL(share));
        if ([op isEqualToString:@"share"]) return Share(host, ReaderURL(share));
        if ([op isEqualToString:@"copy"]) {
            NSURL *url = ReaderURL(share);
            if (!url) return 0;
#if TARGET_OS_IPHONE
            UIPasteboard.generalPasteboard.string = url.absoluteString;
            return ReaderOK;
#else
            NSPasteboard *paste = NSPasteboard.generalPasteboard;
            [paste clearContents];
            return [paste setString:url.absoluteString forType:NSPasteboardTypeString];
#endif
        }
        LQSourceSession *session = objc_getAssociatedObject(host, &ReaderAssociation);
        BOOL matches = [token isEqualToString:session.token];
        if ([op isEqualToString:@"close"]) {
            if (matches) Remove(host, session);
            return ReaderOK;
        }
        if ([op isEqualToString:@"open"]) {
            NSURL *url = ReaderURL(original);
            if (!Secure(url) || !host.window) return 0;
            Remove(host, session);
            session = [[LQSourceSession alloc] init];
            session.host = url.host.lowercaseString;
            session.token = token;
            WKWebViewConfiguration *config = [[WKWebViewConfiguration alloc] init];
            config.websiteDataStore = WKWebsiteDataStore.nonPersistentDataStore;
            config.preferences.javaScriptCanOpenWindowsAutomatically = NO;
            config.allowsAirPlayForMediaPlayback = NO;
            config.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeAll;
            session.page = [[WKWebView alloc] initWithFrame:CGRectZero configuration:config];
            session.page.navigationDelegate = session;
            session.page.UIDelegate = session;
            SetFrame(host, session.page, frame);
            objc_setAssociatedObject(host, &ReaderAssociation, session, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
            [host addSubview:session.page];
            [session.page loadRequest:[NSURLRequest requestWithURL:url cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:18]];
            return ReaderOK | ReaderLoading;
        }
        if (!matches) return 0;
        if ([op isEqualToString:@"frame"]) SetFrame(host, session.page, frame);
        if ([op isEqualToString:@"back"] && session.page.canGoBack) [session.page goBack];
        if ([op isEqualToString:@"forward"] && session.page.canGoForward) [session.page goForward];
        return ReaderOK | (session.page.loading ? ReaderLoading : 0)
            | (session.page.canGoBack ? ReaderBack : 0)
            | (session.page.canGoForward ? ReaderForward : 0)
            | (session.failed ? ReaderFailed : 0);
    }
}

extern "C" void lq_clear_site_data(const uint8_t *identifier, void *ctx, void (*done)(void *)) {
    dispatch_async(dispatch_get_main_queue(), ^{
        @autoreleasepool {
            if (identifier) {
                if (@available(macOS 14.0, iOS 17.0, *)) {
                    NSUUID *uuid = [[NSUUID alloc] initWithUUIDBytes:identifier];
                    WKWebsiteDataStore *store = [WKWebsiteDataStore dataStoreForIdentifier:uuid];
                    NSSet<NSString *> *types = [NSSet setWithArray:@[
                        WKWebsiteDataTypeLocalStorage,
                        WKWebsiteDataTypeSessionStorage,
                        WKWebsiteDataTypeIndexedDBDatabases,
                        WKWebsiteDataTypeCookies,
                        WKWebsiteDataTypeFetchCache,
                        WKWebsiteDataTypeServiceWorkerRegistrations,
                    ]];
                    [store removeDataOfTypes:types modifiedSince:NSDate.distantPast completionHandler:^{
                        if (done) done(ctx);
                    }];
                    return;
                }
            }
            if (done) done(ctx);
        }
    });
}

extern "C" void lq_teardown_webview(void *view) {
    @autoreleasepool {
        WKWebView *page = (__bridge WKWebView *)view;
        if (!page) return;
        WKUserContentController *controller = page.configuration.userContentController;
#if TARGET_OS_IPHONE
        UIWindow *win = page.window;
#endif
        [page stopLoading];
        page.navigationDelegate = nil;
        page.UIDelegate = nil;
        [controller removeAllUserScripts];
        if (@available(macOS 11.0, iOS 14.0, *)) {
            [controller removeAllScriptMessageHandlers];
        }
        [page removeFromSuperview];
        [page loadHTMLString:@"" baseURL:nil];
#if TARGET_OS_IPHONE
        win.hidden = YES;
        if (@available(iOS 13.0, *)) {
            win.windowScene = nil;
        }
#endif
    }
}
