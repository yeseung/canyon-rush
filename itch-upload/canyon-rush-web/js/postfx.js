/* 후처리: 번짐, 햇살, 모션블러, 렌즈 물방울, 색 보정 */
const PostFx = (() => {
    const targets = {},
        passes = {};
    let scene, quad, camera, samples, output;

    function createPass(fragmentShader, uniforms) {
        return new THREE.ShaderMaterial({
            depthTest: false,
            depthWrite: false,
            uniforms,
            vertexShader: Shaders.post.vertex,
            fragmentShader,
        });
    }

    function init({ antialias }) {
        const value = (v) => ({ value: v });
        samples = antialias ? 4 : 0;
        camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
        quad.frustumCulled = false;
        scene = new THREE.Scene().add(quad);
        passes.bright = createPass(Shaders.post.brightPass, { t: value(null), px: value(new THREE.Vector2()) });
        passes.blur = createPass(Shaders.post.blur, { t: value(null), d: value(new THREE.Vector2()) });
        passes.rays = createPass(Shaders.post.sunRays, { t: value(null), c: value(new THREE.Vector2(0.5, 0.9)) });
        passes.composite = createPass(Shaders.post.composite, {
            t: value(null),
            b1: value(null),
            b2: value(null),
            b3: value(null),
            ry: value(null),
            dp: value(null),
            time: value(0),
            bl: value(1),
            blur: value(0),
            wet: value(0),
            asp: value(1),
            flash: value(0),
            sat: value(1.12),
            hurt: value(0),
            barrel: value(0.16),
            fade: value(0),
            uw: value(0),
            ctr: value(new THREE.Vector2(0.5, 0.58)),
        });
        output = passes.composite.uniforms;
    }

    function resize(width, height) {
        for (const target of Object.values(targets)) {
            if (target.depthTexture) target.depthTexture.dispose();
            target.dispose();
        }
        targets.scene = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples });
        targets.scene.depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
        const shrink = (n) =>
            new THREE.WebGLRenderTarget(Math.max(2, (width / n) | 0), Math.max(2, (height / n) | 0), {
                type: THREE.HalfFloatType,
                depthBuffer: false,
            });
        for (const [name, n] of [
            ['small', 4],
            ['medium', 8],
            ['large', 20],
        ]) {
            targets[name] = shrink(n);
            targets[name + 'Swap'] = shrink(n);
        }
        targets.rays = shrink(4);
    }

    function run(renderer, pass, target) {
        quad.material = pass;
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
    }

    // 가로, 세로 순서로 두 번 흐린다
    function blur(renderer, name, source) {
        const target = targets[name],
            swap = targets[name + 'Swap'],
            u = passes.blur.uniforms;
        u.t.value = source.texture;
        u.d.value.set(1 / target.width, 0);
        run(renderer, passes.blur, swap);
        u.t.value = swap.texture;
        u.d.value.set(0, 1 / target.height);
        run(renderer, passes.blur, target);
    }

    function render(renderer, worldScene, worldCamera) {
        renderer.setRenderTarget(targets.scene);
        renderer.clear();
        renderer.render(worldScene, worldCamera);

        passes.bright.uniforms.t.value = targets.scene.texture;
        passes.bright.uniforms.px.value.set(1 / targets.scene.width, 1 / targets.scene.height);
        run(renderer, passes.bright, targets.small);
        blur(renderer, 'small', targets.small);
        blur(renderer, 'medium', targets.small);
        blur(renderer, 'large', targets.medium);
        blur(renderer, 'large', targets.large);
        passes.rays.uniforms.t.value = targets.small.texture;
        run(renderer, passes.rays, targets.rays);

        output.t.value = targets.scene.texture;
        output.b1.value = targets.small.texture;
        output.b2.value = targets.medium.texture;
        output.b3.value = targets.large.texture;
        output.ry.value = targets.rays.texture;
        output.dp.value = targets.scene.depthTexture;
        run(renderer, passes.composite, null);
    }

    // 화면 상태를 셰이더 값으로 옮긴다
    function setLook(look) {
        output.time.value = look.time;
        output.blur.value = look.motionBlur;
        output.wet.value = look.wet;
        output.asp.value = look.aspect;
        output.flash.value = look.flash;
        output.hurt.value = look.hurt;
        output.barrel.value = look.barrel;
        output.fade.value = look.fade;
        output.bl.value = look.bloom;
        output.uw.value = look.underwater;
        output.sat.value = look.saturation;
    }

    return {
        init,
        resize,
        render,
        setLook,
        setRayOrigin(x, y) {
            passes.rays.uniforms.c.value.set(x, y);
        },
    };
})();
