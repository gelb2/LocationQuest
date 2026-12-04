export function waterFragment(reflection) {
  return `
      #include <common>
      #include <bsdfs>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      varying vec3 point;
      varying float shore;
      varying vec4 reflectionUv;
      uniform vec3 color,sun,sunColor,skyTop,skyLow,fogColor;
      uniform float timeAt,fogDistance,detailScale;
      uniform sampler2D tDiffuse,detailNormals,bedColor,materialLayers;
      mat2 turn(float t){return mat2(cos(t),sin(t),-sin(t),cos(t));}
      void main(){
        vec2 position=point.xz;
        vec3 eye=cameraPosition-point;
        float distanceToEye=length(eye)/detailScale;
        vec3 view=isOrthographic ? normalize(vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z)) : normalize(eye);
        float a=dot(position,vec2(.23,.12))-timeAt*.86;
        float b=dot(position,vec2(-.15,.37))+timeAt*.56;
        vec2 bend=vec2(
          sin(position.x*.031+position.y*.026)+sin(position.y*.083)*.47,
          cos(position.y*.048-position.x*.033)+sin(position.x*.053)*.71
        );
        float meterPerPixel=max(length(dFdx(position)),length(dFdy(position)));
        float fine=(1.-smoothstep(80.,340.,distanceToEye))*(1.-smoothstep(.15,1.1,meterPerPixel));
        float bankSwell=smoothstep(.25,6.8,shore);
        vec2 uvA=turn(.43)*(position*.034+bend*.24+vec2(timeAt*.102,-timeAt*.016));
        vec2 uvB=turn(-.69)*(position*.127-bend*.59+vec2(-timeAt*.19,timeAt*.068));
        vec2 swell=texture2D(detailNormals,uvA).rg*2.-1.;
        vec2 chop=texture2D(detailNormals,uvB).rg*2.-1.;
        vec2 drift=vec2(cos(a)*.012,cos(b)*.018)+swell*mix(.035,.085,bankSwell)+chop*mix(.08,.15,bankSwell)*fine;
        vec3 normal=normalize(vec3(drift.x,1.,drift.y));
        vec3 bounce=reflect(-view,normal);
        float fresnel=.10+.86*pow(1.-max(0.,dot(view,normal)),2.7);
        vec3 sky=mix(skyTop,skyLow,1.-smoothstep(-.03,.50,bounce.y));
        ${reflection?`
          vec2 uv=reflectionUv.xy/reflectionUv.w;
          uv=clamp(uv+drift*vec2(.045,.085),.002,.998);
          vec3 plan=texture2D(tDiffuse,uv).rgb*.68;
          plan+=texture2D(tDiffuse,clamp(uv+vec2(.002,-.0018),.002,.998)).rgb*.16;
          plan+=texture2D(tDiffuse,clamp(uv-vec2(.002,-.0018),.002,.998)).rgb*.16;
          sky=mix(sky,plan,.84);
        `:''}
        // Still water keeps the dark of what it mirrors.
        sky = pow(max(sky, 0.), vec3(1.32)) * vec3(.92,.98,1.);
        vec4 basin = texture2D(materialLayers, position / 77. + bend * .032);
        vec4 bedGrain = texture2D(materialLayers, position / 5.3);
        vec3 gravel = texture2D(bedColor, (position + drift * 1.4) / 19.).rgb;
        float flow = texture2D(materialLayers, uvA*.79 + vec2(timeAt*.013,0.)).a;
        float curl = texture2D(materialLayers, uvB*.56 - vec2(timeAt*.036,0.)).a;
        float depth = smoothstep(.12, 10.8, shore) * (2.1 + basin.r * .98);
        float coverage = 1. - exp(-depth * .76);
        vec3 silt = mix(vec3(.100,.087,.042),vec3(.214,.177,.090),basin.r);
        vec3 stones = gravel * vec3(1.04,.95,.74) * .71 + vec3(.035,.032,.021);
        vec3 bed = mix(silt,stones,smoothstep(.29,.64,bedGrain.g)) * (.65+.35*sunColor);
        bed += vec3(.045,.047,.022) * smoothstep(.56,.90,flow*.55+curl*.45) * fine;
        vec3 body = color * (.30+.26*basin.r+.12*flow) + vec3(.008,.024,.017)*basin.b;
        float sunlight = getShadowMask();
        vec3 water = mix(bed, body, coverage) * mix(.64, 1., sunlight);
        water = mix(water, mix(body,sky,.90), min(.94,fresnel*(.50+.50*coverage)));

        float alignment = max(0.,dot(bounce,sun));
        float glint = pow(alignment,170.)*.94 + pow(alignment,40.)*.085;
        float glimmer = smoothstep(.55,.85,flow*.57 + curl*.39 + chop.y*.29);
        water += sunColor * (glint*1.44*sunlight + glimmer*.085*fine*(.35+.65*coverage)*mix(.28, 1., sunlight));
        vec2 fleckA = texture2D(detailNormals, position*.41 + vec2(timeAt*.11,-timeAt*.07)).rg*2.-1.;
        vec2 fleckB = texture2D(detailNormals, turn(1.1)*position*.67 - vec2(timeAt*.09,timeAt*.12)).rg*2.-1.;
        vec3 facet = normalize(vec3(drift.x + fleckA.x*.34 + fleckB.x*.28, 1., drift.y + fleckA.y*.34 + fleckB.y*.28));
        float spark = pow(max(0.,dot(reflect(-view,facet),sun)), 240.) * (isOrthographic ? .25 : 1.);
        float path = pow(max(0.,dot(normalize(vec3(bounce.x,0.,bounce.z)),normalize(vec3(sun.x,0.,sun.z)))),6.);
        float grazing = isOrthographic ? 0. : pow(1.-max(0.,view.y),3.);
        water += sunColor * sunlight * (spark*3.2 + path*grazing*smoothstep(.16,.40,fleckA.x+fleckB.y)*1.15);
        float foam = (1. - smoothstep(.10, 2.15, shore)) * smoothstep(.57,.79,flow*.54+curl*.59);
        water = mix(water, mix(sunColor, skyLow, .46) * .64, foam * .46);
        float fog=1.-exp(-distanceToEye*distanceToEye/(fogDistance*fogDistance));
        fog=isOrthographic?fog*.23:fog*.8;
        gl_FragColor=vec4(mix(water,fogColor,fog),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
}
