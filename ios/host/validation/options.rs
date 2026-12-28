// 실행 인자로 받은 조건. `--이름=값` 꼴이다. start.js 도 같은 값을 읽는다.
// 표준 라이브러리만 쓴다. ios/tests/host.test.mjs 가 맥에서 이 파일의 시험을 돌린다.
use std::collections::BTreeMap;

pub struct Options {
    pub values: BTreeMap<String, String>,
}

impl Options {
    /// 첫 인자는 앱의 이름이다. 값이 없으면 "1" 로 읽는다.
    pub fn read(arguments: impl IntoIterator<Item = String>) -> Self {
        let values = arguments
            .into_iter()
            .skip(1)
            .filter_map(|each| {
                let each = each.strip_prefix("--")?;
                let (name, value) = each.split_once('=').unwrap_or((each, "1"));
                (!name.is_empty()).then(|| (name.to_owned(), value.to_owned()))
            })
            .collect();
        Self { values }
    }

    pub fn text<'a>(&'a self, name: &str, plain: &'a str) -> &'a str {
        self.values.get(name).map_or(plain, String::as_str)
    }

    /// 결과 파일의 이름. 폴더 밖을 가리키지 못한다.
    pub fn name(&self) -> String {
        self.text("name", "run").replace(['/', '\\'], "-")
    }

    /// 묶음에 든 판의 이름. 없으면 묶음의 첫 판을 연다.
    pub fn build(&self) -> Option<&str> {
        self.values.get("build").map(String::as_str)
    }

    /// 여는 주소. 늘 첫 화면이고, 재는 회차만 씨앗을 고정한다. 자리와 시각은 start.js 가 전투에 들어간 뒤에 맞춘다.
    /// `--entry=address` 는 첫 화면의 문이 없던 옛 판을 견줄 때만 쓴다. 새 판에서는 첫 화면이 뜨고 재지 않는다.
    pub fn page(&self) -> String {
        if self.values.is_empty() {
            return "game-map/home.html".to_owned();
        }
        if self.text("entry", "home") != "address" {
            return format!("game-map/home.html?debug&seed={}", self.text("seed", "2"));
        }
        format!(
            "game-map/index.html?city=seoul&view=3d&battle=1&light=day&debug&region={}&at={}&clock={}&seed={}",
            self.text("region", "yongsan"),
            self.text("at", "37.566344,126.990997"),
            self.text("clock", "14:00"),
            self.text("seed", "2")
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn given(arguments: &[&str]) -> Options {
        Options::read(
            std::iter::once("/앱/SBCheat")
                .chain(arguments.iter().copied())
                .map(str::to_owned),
        )
    }

    #[test]
    fn names_and_values_are_split_once() {
        let options = given(&["--build=y70", "--far", "--pour=a=b", "ipad", "--", "--=x"]);
        assert_eq!(options.build(), Some("y70"));
        assert_eq!(options.text("far", "0"), "1");
        assert_eq!(options.text("pour", ""), "a=b");
        assert_eq!(options.values.len(), 3);
    }

    #[test]
    fn a_tap_on_the_icon_opens_the_first_screen() {
        let options = given(&[]);
        assert_eq!((options.name().as_str(), options.build()), ("run", None));
        assert_eq!(options.page(), "game-map/home.html");
    }

    #[test]
    fn a_run_opens_the_first_screen_too() {
        for scene in ["--scene=open", "--scene=pair", "--at=37.5,127.0"] {
            assert_eq!(given(&[scene]).page(), "game-map/home.html?debug&seed=2");
        }
        assert_eq!(
            given(&["--seed=7", "--entry=home"]).page(),
            "game-map/home.html?debug&seed=7"
        );
    }

    #[test]
    fn an_older_build_opens_the_fixed_place_and_time() {
        assert_eq!(
            given(&["--entry=address"]).page(),
            "game-map/index.html?city=seoul&view=3d&battle=1&light=day&debug&region=yongsan&at=37.566344,126.990997&clock=14:00&seed=2"
        );
        assert!(given(&["--entry=address", "--seed=7", "--region=jongno"])
            .page()
            .ends_with("region=jongno&at=37.566344,126.990997&clock=14:00&seed=7"));
    }

    #[test]
    fn a_result_name_stays_in_the_folder() {
        assert_eq!(given(&["--name=../../x"]).name(), "..-..-x");
    }
}
