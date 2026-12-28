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
