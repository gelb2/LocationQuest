// 트랙패드와 마우스의 휠, 트랙패드로 벌리고 오므리는 동작을 페이지에 `wheel` 로 알린다.
// 페이지가 밀리지 않게 웹 화면의 스크롤을 꺼 두면(ios/host/screen.rs) WebKit 이 휠을 페이지에 알리지 않고, 트랙패드로 벌리는 동작은 켜 두어도 알리지 않는다.
// 목록처럼 안에서 밀리는 칸은 WebKit 이 스스로 민다.
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>
#include <math.h>

/// Chrome 이 트랙패드로 벌린 손가락을 알리는 꼴과 같다: `ctrlKey` 를 켠 휠이고, 100 이 e 배다(game-map/src/world-real/camera/explore-zoom.js 의 pinchRate).
static const double spreadPixels = 100;

@interface LQTrackpad : NSObject <UIGestureRecognizerDelegate>
@end

@implementation LQTrackpad {
    __weak WKWebView *_page;
    CGPoint _panned;
    CGFloat _spread;
}

+ (void)attach:(WKWebView *)page {
    LQTrackpad *own = [LQTrackpad new];
    own->_page = page;
    UIPanGestureRecognizer *scroll = [[UIPanGestureRecognizer alloc] initWithTarget:own action:@selector(scroll:)];
    scroll.allowedScrollTypesMask = UIScrollTypeMaskAll;
    UIPinchGestureRecognizer *spread = [[UIPinchGestureRecognizer alloc] initWithTarget:own action:@selector(spread:)];
    for (UIGestureRecognizer *each in @[scroll, spread]) {
        each.delegate = own;
        each.cancelsTouchesInView = NO;
        [page addGestureRecognizer:each];
    }
    objc_setAssociatedObject(page, @selector(attach:), own, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
}

/// 화면을 짚은 손가락은 게임이 직접 읽는다. 여기서는 트랙패드와 마우스가 보내는 것만 받는다.
- (BOOL)gestureRecognizer:(UIGestureRecognizer *)gesture shouldReceiveEvent:(UIEvent *)event {
    return event.type == ([gesture isKindOfClass:UIPanGestureRecognizer.class] ? UIEventTypeScroll : UIEventTypeTransform);
}

- (BOOL)gestureRecognizer:(UIGestureRecognizer *)gesture shouldRecognizeSimultaneouslyWithGestureRecognizer:(UIGestureRecognizer *)other {
    return YES;
}

- (void)scroll:(UIPanGestureRecognizer *)gesture {
    CGPoint now = [gesture translationInView:_page];
    if (gesture.state == UIGestureRecognizerStateBegan) _panned = CGPointZero;
    [self tellX:_panned.x - now.x y:_panned.y - now.y spread:NO at:[gesture locationInView:_page]];
    _panned = now;
}

- (void)spread:(UIPinchGestureRecognizer *)gesture {
    if (gesture.state == UIGestureRecognizerStateBegan) _spread = 1;
    if (gesture.scale > 0 && _spread > 0) [self tellX:0 y:-spreadPixels * log(gesture.scale / _spread) spread:YES at:[gesture locationInView:_page]];
    _spread = gesture.scale;
}

- (void)tellX:(double)x y:(double)y spread:(BOOL)spread at:(CGPoint)at {
    if ((!x && !y) || !isfinite(x) || !isfinite(y)) return;
    NSString *told = [NSString stringWithFormat:@"document.elementFromPoint(%f,%f)?.dispatchEvent(new WheelEvent('wheel',{deltaX:%f,deltaY:%f,clientX:%f,clientY:%f,ctrlKey:%@,bubbles:true,cancelable:true,composed:true}))", at.x, at.y, x, y, at.x, at.y, spread ? @"true" : @"false"];
    [_page evaluateJavaScript:told completionHandler:nil];
}

@end
