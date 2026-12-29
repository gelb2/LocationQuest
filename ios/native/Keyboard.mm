// 외장 키보드의 누름과 뗌을 페이지에 `lq:key` 로 알린다. 웹 화면이 키를 받지 못하는 동안에도 게임이 키를 듣게 한다.
// 정해 둔 키의 이름만 보내고 글자는 보내지 않는다. 키마다 할 일과, 웹 화면이 함께 알린 같은 누름을 거르는 일은 페이지가 한다(game-mode/src/input/hardware-keys.js).
#import <GameController/GameController.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

@interface LQKeyboard : NSObject
@end

@implementation LQKeyboard {
    __weak WKWebView *_page;
    NSDictionary<NSNumber *, NSString *> *_names;
    GCKeyboardInput *_input;
    /// 지금 듣는 차례. 앞 차례의 처리기가 대기열에 남긴 키는 이 수가 달라 버려진다.
    NSUInteger _turn;
}

/// 메인 스레드에서 부른다. 키보드의 처리기는 앱에 하나뿐이라 받는 쪽도 하나만 두고, 화면이 바뀌면 앞 화면을 취소한 뒤 보낼 곳을 바꾼다.
+ (void)attach:(WKWebView *)page {
    static LQKeyboard *own;
    if (!own) own = [LQKeyboard new];
    [own cancel];
    own->_page = page;
    [own listen];
}

- (instancetype)init {
    if (!(self = [super init])) return nil;
    _names = @{
        @(GCKeyCodeKeyW): @"KeyW", @(GCKeyCodeKeyA): @"KeyA", @(GCKeyCodeKeyS): @"KeyS", @(GCKeyCodeKeyD): @"KeyD",
        @(GCKeyCodeKeyQ): @"KeyQ", @(GCKeyCodeKeyR): @"KeyR", @(GCKeyCodeKeyH): @"KeyH",
        @(GCKeyCodeUpArrow): @"ArrowUp", @(GCKeyCodeDownArrow): @"ArrowDown",
        @(GCKeyCodeLeftArrow): @"ArrowLeft", @(GCKeyCodeRightArrow): @"ArrowRight",
        @(GCKeyCodeTab): @"Tab", @(GCKeyCodeEscape): @"Escape",
        @(GCKeyCodeReturnOrEnter): @"Enter", @(GCKeyCodeSpacebar): @"Space",
        @(GCKeyCodeOne): @"Digit1", @(GCKeyCodeTwo): @"Digit2", @(GCKeyCodeThree): @"Digit3", @(GCKeyCodeFour): @"Digit4",
        @(GCKeyCodeFive): @"Digit5",
        @(GCKeyCodeLeftShift): @"ShiftLeft", @(GCKeyCodeRightShift): @"ShiftRight",
    };
    NSNotificationCenter *center = NSNotificationCenter.defaultCenter;
    [center addObserver:self selector:@selector(changed:) name:GCKeyboardDidConnectNotification object:nil];
    [center addObserver:self selector:@selector(changed:) name:GCKeyboardDidDisconnectNotification object:nil];
    [center addObserver:self selector:@selector(resign:) name:UIApplicationWillResignActiveNotification object:nil];
    return self;
}

/// 키보드가 이어지거나 떨어졌다. 둘을 이어 쓰다 하나만 떨어져도 어느 키가 남았는지 알 수 없으므로 모두 놓는다.
- (void)changed:(NSNotification *)notification {
    if (!NSThread.isMainThread) {
        dispatch_async(dispatch_get_main_queue(), ^{ [self changed:notification]; });
        return;
    }
    [self cancel];
    [self listen];
}

- (void)resign:(NSNotification *)notification {
    [self cancel];
}

/// 앞 장치의 처리기를 떼고 지금 이어진 키보드만 듣는다.
- (void)listen {
    _input.keyChangedHandler = nil;
    const NSUInteger turn = ++_turn;
    GCKeyboard *keyboard = GCKeyboard.coalescedKeyboard;
    _input = keyboard.keyboardInput;
    if (!_input) return;
    keyboard.handlerQueue = dispatch_get_main_queue();
    __weak LQKeyboard *weak = self;
    _input.keyChangedHandler = ^(GCKeyboardInput *input, GCControllerButtonInput *key, GCKeyCode code, BOOL pressed) {
        LQKeyboard *own = weak;
        if (own && own->_turn == turn) [own key:code pressed:pressed on:input];
    };
}

- (void)key:(GCKeyCode)code pressed:(BOOL)pressed on:(GCKeyboardInput *)input {
    NSString *name = _names[@(code)];
    if (!name || UIApplication.sharedApplication.applicationState != UIApplicationStateActive) return;
    // Cmd, Ctrl, Alt 와 함께 누른 것은 iPadOS 와 웹 화면의 단축키다. 뗌은 늘 알려 누른 채로 남지 않게 한다.
    if (pressed && [self shortcut:input]) return;
    [self tell:[NSString stringWithFormat:@"{code:'%@',down:%@}", name, pressed ? @"true" : @"false"]];
}

- (BOOL)shortcut:(GCKeyboardInput *)input {
    const GCKeyCode modifiers[] = { GCKeyCodeLeftGUI, GCKeyCodeRightGUI, GCKeyCodeLeftControl, GCKeyCodeRightControl, GCKeyCodeLeftAlt, GCKeyCodeRightAlt };
    for (GCKeyCode each : modifiers) if ([input buttonForKeyCode:each].isPressed) return YES;
    return NO;
}

- (void)cancel {
    [self tell:@"{cancel:true}"];
}

- (void)tell:(NSString *)detail {
    [_page evaluateJavaScript:[NSString stringWithFormat:@"window.dispatchEvent(new CustomEvent('lq:key',{detail:%@}));0", detail] completionHandler:nil];
}

@end
