// SB 치트의 첫 화면. 웹 화면이 꺼져도 누를 수 있도록 iOS에 단추를 붙인다.
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>

extern "C" void lq_open_home(WKWebView *page) {
    NSURL *home = [NSURL URLWithString:@"tauri://localhost/game-map/home.html"];
    [page loadRequest:[NSURLRequest requestWithURL:home]];
}

// 메인 스레드에서만 부른다. 새 문서가 열리기 전에는 다시 누를 수 있다.
extern "C" void lq_show_retry(WKWebView *page, bool show) {
    static char key;
    UIButton *button = objc_getAssociatedObject(page, &key);
    if (!show) {
        [button removeFromSuperview];
        objc_setAssociatedObject(page, &key, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        return;
    }
    if (button) return;
    __weak WKWebView *weakPage = page;
    UIAction *retry = [UIAction actionWithHandler:^(UIAction *action) {
        lq_open_home(weakPage);
    }];
    UIButtonConfiguration *style = [UIButtonConfiguration filledButtonConfiguration];
    retry.title = @"첫 화면 다시 열기";
    style.buttonSize = UIButtonConfigurationSizeLarge;
    button = [UIButton buttonWithConfiguration:style primaryAction:retry];
    button.translatesAutoresizingMaskIntoConstraints = NO;
    [page addSubview:button];
    [NSLayoutConstraint activateConstraints:@[
        [button.centerXAnchor constraintEqualToAnchor:page.centerXAnchor],
        [button.centerYAnchor constraintEqualToAnchor:page.centerYAnchor]
    ]];
    objc_setAssociatedObject(page, &key, button, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
}

// 앱이 활성화된 뒤에만 이 창과 이 웹 화면을 고친다. 다른 창의 초점을 가져오지 않는다.
static NSString *checkView(WKWebView *page, UIViewController *host) {
    UIView *root = host.viewIfLoaded;
    UIWindow *window = root.window ?: page.window;
    if (!window || window.rootViewController != host) return @"게임 창 미연결";
    NSMutableArray<NSString *> *fixed = [NSMutableArray array];
    if (!window.windowScene) {
        for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
            if (![scene isKindOfClass:UIWindowScene.class] ||
                ![scene.session.role isEqualToString:UIWindowSceneSessionRoleApplication] ||
                scene.activationState != UISceneActivationStateForegroundActive) continue;
            window.windowScene = (UIWindowScene *)scene;
            [fixed addObject:@"장면 연결"];
            break;
        }
    }
    if (!window.windowScene || window.windowScene.activationState != UISceneActivationStateForegroundActive) return @"창 활성 대기";
    if (CGRectIsEmpty(window.bounds)) {
        window.frame = window.windowScene.coordinateSpace.bounds;
        [fixed addObject:@"창 크기"];
    }
    if (window.hidden || window.alpha == 0 || !window.windowScene.keyWindow) {
        window.alpha = 1;
        [window makeKeyAndVisible];
        [fixed addObject:@"창 표시"];
    }
    if (!page.superview) {
        [root addSubview:page];
        [fixed addObject:@"웹 화면 연결"];
    }
    if (root.hidden || page.hidden || root.alpha == 0 || page.alpha == 0) {
        root.hidden = page.hidden = NO;
        root.alpha = page.alpha = 1;
        [fixed addObject:@"웹 화면 표시"];
    }
    if (CGRectIsEmpty(root.bounds)) {
        root.frame = window.bounds;
        [fixed addObject:@"화면 크기"];
    }
    if (page.superview == root && (CGRectIsEmpty(page.bounds) || !CGRectIntersectsRect(page.frame, root.bounds))) {
        page.frame = root.bounds;
        [fixed addObject:@"웹 화면 크기"];
    }
    if (fixed.count) [root layoutIfNeeded];
    NSString *result = [NSString stringWithFormat:@"창 %.0fx%.0f 웹 %.0fx%.0f 주소 %d 읽는 중 %d 복구 %@",
        window.bounds.size.width, window.bounds.size.height, page.bounds.size.width, page.bounds.size.height,
        page.URL != nil, page.loading, fixed.count ? [fixed componentsJoinedByString:@", "] : @"없음"];
    return result;
}

extern "C" void lq_check_view(WKWebView *page, UIViewController *host, char *buffer, size_t size) {
    [checkView(page, host) getCString:buffer maxLength:size encoding:NSUTF8StringEncoding];
}
