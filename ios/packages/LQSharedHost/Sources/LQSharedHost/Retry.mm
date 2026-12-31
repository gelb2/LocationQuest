// SB 치트의 첫 화면. 웹 화면이 꺼져도 누를 수 있도록 iOS에 단추를 붙인다.
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>
#import "LQSharedHost.h"

// The Rust entry policy supplies the recovery URL for the compiled app.
extern "C" const char *lq_recovery_url(void);

static char retryKey;
static char loadingKey;

// WebKit이 문서를 바꿔도 가려지지 않게 같은 부모의 웹 화면 위에 붙인다.
static void placeAbove(WKWebView *page, UIView *item) {
    UIView *host = page.superview;
    if (!host || !item) return;
    if (item.superview != host) {
        [item removeFromSuperview];
        [host insertSubview:item aboveSubview:page];
        [NSLayoutConstraint activateConstraints:@[
            [item.centerXAnchor constraintEqualToAnchor:host.centerXAnchor],
            [item.centerYAnchor constraintEqualToAnchor:host.centerYAnchor]
        ]];
    }
    [host bringSubviewToFront:item];
}

extern "C" void lq_open_home(WKWebView *page) {
    if (!page) return;
    UIStackView *loading = objc_getAssociatedObject(page, &loadingKey);
    UILabel *label = (UILabel *)loading.arrangedSubviews.lastObject;
    label.text = @"첫 화면 다시 여는 중";
    NSURL *home = [NSURL URLWithString:[NSString stringWithUTF8String:lq_recovery_url()]];
    [page loadRequest:[NSURLRequest requestWithURL:home]];
}

// 앱의 본문은 가리지 않고, 흰 문서에서도 읽을 수 있게 글자와 진행 표시 뒤에만 바탕을 둔다.
extern "C" void lq_loading(WKWebView *page, bool show) {
    if (!page) return;
    UIStackView *loading = objc_getAssociatedObject(page, &loadingKey);
    if (!show) {
        [loading removeFromSuperview];
        objc_setAssociatedObject(page, &loadingKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        return;
    }
    if (objc_getAssociatedObject(page, &retryKey)) return;
    if (!loading) {
        UIActivityIndicatorView *spinner = [[UIActivityIndicatorView alloc] initWithActivityIndicatorStyle:UIActivityIndicatorViewStyleMedium];
        spinner.color = UIColor.whiteColor;
        [spinner startAnimating];
        UILabel *label = [[UILabel alloc] initWithFrame:CGRectZero];
        label.text = @"NOW LOADING";
        label.textColor = UIColor.whiteColor;
        label.font = [UIFont systemFontOfSize:16 weight:UIFontWeightSemibold];

        loading = [[UIStackView alloc] initWithArrangedSubviews:@[spinner, label]];
        loading.alignment = UIStackViewAlignmentCenter;
        loading.spacing = 10;
        loading.layoutMarginsRelativeArrangement = YES;
        loading.directionalLayoutMargins = NSDirectionalEdgeInsetsMake(12, 16, 12, 16);
        loading.backgroundColor = [UIColor colorWithRed:0.05 green:0.12 blue:0.17 alpha:1];
        loading.layer.cornerRadius = 10;
        loading.userInteractionEnabled = NO;
        loading.translatesAutoresizingMaskIntoConstraints = NO;
        objc_setAssociatedObject(page, &loadingKey, loading, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    }
    placeAbove(page, loading);
}

// 메인 스레드에서만 부른다. 새 문서가 열리기 전에는 다시 누를 수 있다.
extern "C" void lq_show_retry(WKWebView *page, bool show) {
    if (!page) return;
    UIButton *button = objc_getAssociatedObject(page, &retryKey);
    if (!show) {
        [button removeFromSuperview];
        objc_setAssociatedObject(page, &retryKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        return;
    }
    lq_loading(page, false);
    if (button) return;
    __weak WKWebView *weakPage = page;
    UIAction *retry = [UIAction actionWithHandler:^(UIAction *action) {
        if (WKWebView *strongPage = weakPage) {
            lq_open_home(strongPage);
        }
    }];
    UIButtonConfiguration *style = [UIButtonConfiguration filledButtonConfiguration];
    retry.title = @"첫 화면 다시 열기";
    style.baseForegroundColor = UIColor.whiteColor;
    style.baseBackgroundColor = [UIColor colorWithRed:0.04 green:0.27 blue:0.50 alpha:1];
    style.buttonSize = UIButtonConfigurationSizeLarge;
    button = [UIButton buttonWithConfiguration:style primaryAction:retry];
    button.translatesAutoresizingMaskIntoConstraints = NO;
    placeAbove(page, button);
    objc_setAssociatedObject(page, &retryKey, button, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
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
    placeAbove(page, objc_getAssociatedObject(page, &loadingKey));
    placeAbove(page, objc_getAssociatedObject(page, &retryKey));
    if (fixed.count) [root layoutIfNeeded];
    NSString *result = [NSString stringWithFormat:@"창 %.0fx%.0f 웹 %.0fx%.0f 주소 %d 읽는 중 %d 복구 %@",
        window.bounds.size.width, window.bounds.size.height, page.bounds.size.width, page.bounds.size.height,
        page.URL != nil, page.loading, fixed.count ? [fixed componentsJoinedByString:@", "] : @"없음"];
    return result;
}

extern "C" void lq_check_view(WKWebView *page, UIViewController *host, char *buffer, size_t size) {
    [checkView(page, host) getCString:buffer maxLength:size encoding:NSUTF8StringEncoding];
}
