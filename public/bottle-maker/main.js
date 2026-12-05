// グローバル変数
let scene, camera, renderer, controls;
let bottleMesh;
let bottleMeshes = [];
let labelTexture = null;
let originalBottleTexture = null;
let isLoaded = false;
let uploadedOverlayImage = null;
let textureUpdateVersion = 0;
let environmentReady = false;

// 3Dプレビューの背景色を変更（design.tsx から呼ぶ）
window.setBottleBackground = function (hex) {
  if (typeof scene !== "undefined" && scene && window.THREE) scene.background = new THREE.Color(hex);
  window.__bottleBg = hex;
};

// UV展開図のオーバーレイ領域（px）
const OVERLAY_REGION = { x: 169, y: 466, width: 661, height: 502 };
// ラベル上辺中央の凹み（ネックシール部）。領域左上からの相対px
const NOTCH = { x1: 188, xm: 331, x2: 476, depth: 28 };
// A4デザイン上端の切り落とし割合（ネックシール帯の高さ）
const OVERLAY_CROP_TOP = 0.083;

// マウスコントロール用変数
let mouseX = 0,
  mouseY = 0;
let targetRotationX = 0,
  targetRotationY = 0;
let rotationX = 0,
  rotationY = 0;

// テクスチャ品質を向上させるヘルパー関数
function improveTextureQuality(texture) {
  if (!texture) return;

  const maxAnisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 16;
  texture.anisotropy = maxAnisotropy;

  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;

  if ("colorSpace" in texture && THREE.SRGBColorSpace) {
    texture.colorSpace = THREE.SRGBColorSpace;
  } else if ("encoding" in texture && THREE.sRGBEncoding) {
    texture.encoding = THREE.sRGBEncoding;
  }

  texture.needsUpdate = true;
}

// 統一されたマテリアル設定を適用する関数
function applyMaterialSettings(material) {
  if (!material) return;

  if ("envMapIntensity" in material) {
    material.envMapIntensity = 0.7;
  }

  material.needsUpdate = true;
}

function forceGunmetal(material) {
  if (!material) return;

  material.color.setRGB(0.18, 0.18, 0.18);
  material.metalness = 1.0;
  material.roughness = 0.15;

  material.metalnessMap = null;
  material.roughnessMap = null;

  material.needsUpdate = true;
}

function loadHDREnvironment() {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  new THREE.RGBELoader().load(
    "/bottle-maker/assets/models/studio_small_09_4k.hdr",
    (hdrTexture) => {
      const envMap = pmremGenerator.fromEquirectangular(hdrTexture).texture;

      scene.environment = envMap;
      scene.background = new THREE.Color(window.__bottleBg || 0xf0f0f0);
      environmentReady = true;

      hdrTexture.dispose();
      pmremGenerator.dispose();

      if (renderer && scene && camera) {
        renderer.render(scene, camera);
      }
    },
    undefined,
    (err) => {
      console.error("HDR読み込みエラー:", err);
      environmentReady = false;
      pmremGenerator.dispose();
    }
  );
}

// 初期化実行（動的スクリプト挿入時はDOMが既にロード済みのため直接呼び出し）
(function () {
  if (typeof THREE === "undefined") {
    console.error("Three.jsが読み込まれていません");
    showErrorMessage("Three.jsが読み込まれていません。ページを再読み込みしてください。");
    return;
  }
  console.log("Three.js読み込み確認完了");
  initializeApp();
})();

// 初期化関数
function initializeApp() {
  try {
    setupThreeJS();
    setupEventListeners();
    setupRadioActiveState();
    createBottle();
    animate();
  } catch (error) {
    console.error("initializeApp エラー:", error);
    showErrorMessage("初期化中にエラーが発生しました: " + error.message);
  }
}

// ラジオ項目のis-active切り替え
function setupRadioActiveState() {
  const radioItems = document.querySelectorAll(".control__radio-item");
  if (!radioItems || radioItems.length === 0) return;

  function applyActiveStateByChecked() {
    radioItems.forEach((item) => {
      const input = item.querySelector('input[type="radio"]');
      if (input && input.checked) {
        item.classList.add("is-active");
      } else {
        item.classList.remove("is-active");
      }
    });
  }

  const radios = document.querySelectorAll('.control__radio-item input[type="radio"]');
  radios.forEach((radio) => {
    radio.addEventListener("change", applyActiveStateByChecked);
  });

  applyActiveStateByChecked();
}

// Three.jsのセットアップ
function setupThreeJS() {
  console.log("setupThreeJS 開始");
  const canvas = document.getElementById("bottleCanvas");
  const container = document.getElementById("bottleContainer");

  console.log("Canvas要素:", canvas);
  console.log("Container要素:", container);

  if (!canvas) {
    throw new Error("Canvas要素が見つかりません");
  }

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf0f0f0);

  const initW = container ? container.clientWidth : canvas.clientWidth;
  const initH = container ? container.clientHeight : canvas.clientHeight;

  camera = new THREE.PerspectiveCamera(75, initW / initH, 0.1, 1000);
  camera.position.set(0, 0, 5);

  renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setSize(initW, initH, false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  if ("outputColorSpace" in renderer && THREE.SRGBColorSpace) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  } else if ("outputEncoding" in renderer && THREE.sRGBEncoding) {
    renderer.outputEncoding = THREE.sRGBEncoding;
  }

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;

  setupLighting();
  loadHDREnvironment();
  setupSimpleMouseControls();

  window.addEventListener("resize", onWindowResize);

  function setupSimpleMouseControls() {
    const canvas = document.getElementById("bottleCanvas");
    let isMouseDown = false;

    canvas.addEventListener("mousedown", (event) => {
      isMouseDown = true;
      mouseX = event.clientX;
      mouseY = event.clientY;
    });

    canvas.addEventListener("mousemove", (event) => {
      if (!isMouseDown) return;

      const deltaX = event.clientX - mouseX;
      const deltaY = event.clientY - mouseY;

      targetRotationY += deltaX * 0.01;
      targetRotationX += deltaY * 0.01;

      mouseX = event.clientX;
      mouseY = event.clientY;
    });

    canvas.addEventListener("mouseup", () => {
      isMouseDown = false;
    });

    canvas.addEventListener("mouseleave", () => {
      isMouseDown = false;
    });

    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      const delta = event.deltaY * 0.01;
      camera.position.z += delta;
      camera.position.z = Math.max(2, Math.min(10, camera.position.z));
    });

    let isTouchRotating = false;
    let touchStartX = 0;
    let touchStartY = 0;

    let isPinching = false;
    let pinchStartDistance = 0;
    let pinchStartCameraZ = 0;
    let pinchCx = 0;
    let pinchCy = 0;

    function distanceBetweenTouches(touches) {
      const dx = touches[0].clientX - touches[1].clientX;
      const dy = touches[0].clientY - touches[1].clientY;
      return Math.hypot(dx, dy);
    }

    canvas.addEventListener(
      "touchstart",
      (event) => {
        if (!event.touches) return;
        if (event.touches.length === 1) {
          isTouchRotating = true;
          isPinching = false;
          touchStartX = event.touches[0].clientX;
          touchStartY = event.touches[0].clientY;
        } else if (event.touches.length >= 2) {
          isTouchRotating = false;
          isPinching = true;
          pinchStartDistance = distanceBetweenTouches(event.touches);
          pinchStartCameraZ = camera.position.z;
          pinchCx = (event.touches[0].clientX + event.touches[1].clientX) / 2;
          pinchCy = (event.touches[0].clientY + event.touches[1].clientY) / 2;
        }
      },
      { passive: false }
    );

    canvas.addEventListener(
      "touchmove",
      (event) => {
        if (!event.touches) return;
        event.preventDefault();

        if (isTouchRotating && event.touches.length === 1) {
          const tx = event.touches[0].clientX;
          const ty = event.touches[0].clientY;
          const deltaX = tx - touchStartX;
          const deltaY = ty - touchStartY;
          targetRotationY += deltaX * 0.01;
          targetRotationX += deltaY * 0.01;
          touchStartX = tx;
          touchStartY = ty;
        } else if (isPinching && event.touches.length >= 2) {
          const currentDistance = distanceBetweenTouches(event.touches);
          const scale = currentDistance / (pinchStartDistance || currentDistance);
          const desiredZ = pinchStartCameraZ / (scale || 1);
          camera.position.z = Math.max(2, Math.min(10, desiredZ));
          // 2本指の中心の移動で上下左右に平行移動
          const cx = (event.touches[0].clientX + event.touches[1].clientX) / 2;
          const cy = (event.touches[0].clientY + event.touches[1].clientY) / 2;
          const h = canvas.clientHeight || 400;
          const worldPerPx = (2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360)) / h;
          camera.position.x = Math.max(-3, Math.min(3, camera.position.x - (cx - pinchCx) * worldPerPx));
          camera.position.y = Math.max(-3, Math.min(3, camera.position.y + (cy - pinchCy) * worldPerPx));
          pinchCx = cx;
          pinchCy = cy;
        }
      },
      { passive: false }
    );

    canvas.addEventListener(
      "touchend",
      (event) => {
        if (event.touches.length === 0) {
          isTouchRotating = false;
          isPinching = false;
        } else if (event.touches.length === 1) {
          isPinching = false;
          isTouchRotating = true;
          touchStartX = event.touches[0].clientX;
          touchStartY = event.touches[0].clientY;
        }
      },
      { passive: false }
    );

    canvas.addEventListener(
      "touchcancel",
      () => {
        isTouchRotating = false;
        isPinching = false;
      },
      { passive: false }
    );
  }

  function setupLighting() {
    // 環境（HDR）の映り込みを主役にして、コントラストのあるスタジオ照明にする
    scene.add(new THREE.HemisphereLight(0xffffff, 0x20232a, 0.3));

    // キーライト（影を落とす）
    const keyLight = new THREE.DirectionalLight(0xfff4e6, 0.9);
    keyLight.position.set(6, 12, 8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.radius = 6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    scene.add(keyLight);

    // 左右の縁取りライト（ガラスの輪郭・縦のハイライトを出す）
    const rimL = new THREE.DirectionalLight(0xcfe3ff, 0.7);
    rimL.position.set(-9, 4, -6);
    scene.add(rimL);
    const rimR = new THREE.DirectionalLight(0xffe2c4, 0.6);
    rimR.position.set(9, 3, -7);
    scene.add(rimR);

    // 足元の接地影（ボトルの下に落ちるやわらかい影）
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, "rgba(0,0,0,0.75)");
    grad.addColorStop(0.45, "rgba(0,0,0,0.35)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const shadowTex = new THREE.CanvasTexture(c);
    const contact = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 4.6),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = -3.02;
    contact.name = "contactShadow";
    contact.renderOrder = 2;
    scene.add(contact);

    // 足元にスポットライトが当たったような淡い光だまり（暗い背景で床の存在感を出す。明るい背景では目立たない）
    const c2 = document.createElement("canvas");
    c2.width = c2.height = 256;
    const g2 = c2.getContext("2d");
    const gr2 = g2.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr2.addColorStop(0, "rgba(255,255,255,0.32)");
    gr2.addColorStop(0.5, "rgba(255,255,255,0.12)");
    gr2.addColorStop(1, "rgba(255,255,255,0)");
    g2.fillStyle = gr2;
    g2.fillRect(0, 0, 256, 256);
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 11),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = -3.03;
    pool.name = "floorGlow";
    scene.add(pool);
  }
}

// GLBファイル読み込み
function createBottle() {
  console.log("createBottle(GLB/keep-camera) 開始");

  const loader = new THREE.GLTFLoader();
  const MODEL_URL = "/bottle-maker/assets/models/bottle_3.19-2.glb";

  loader.load(
    MODEL_URL,
    (gltf) => {
      const root = gltf.scene || gltf.scenes[0];
      if (!root) {
        showErrorMessage("GLBのsceneが見つかりません");
        return;
      }

      root.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (!o.name) o.name = o.uuid.slice(0, 8);

          if (Array.isArray(o.material)) {
            o.material = o.material.map((m) => (m ? m.clone() : m));
          } else if (o.material) {
            o.material = o.material.clone();
          }

          if (o.material) {
            const materials = Array.isArray(o.material) ? o.material : [o.material];
            materials.forEach((m) => {
              if (!m) return;
              const textures = [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap, m.emissiveMap];
              textures.forEach((tex) => {
                if (tex) improveTextureQuality(tex);
              });
              applyMaterialSettings(m);
            });
            // 光沢（クリアコート）を足して、ガラス・ラベルの質感を上げる
            if (!Array.isArray(o.material) && o.material.isMeshStandardMaterial && THREE.MeshPhysicalMaterial) {
              const sm = o.material;
              const pm = new THREE.MeshPhysicalMaterial({
                name: sm.name, color: sm.color, map: sm.map, metalness: sm.metalness, roughness: sm.roughness,
                normalMap: sm.normalMap, roughnessMap: sm.roughnessMap, metalnessMap: sm.metalnessMap, aoMap: sm.aoMap,
                emissive: sm.emissive, emissiveMap: sm.emissiveMap, emissiveIntensity: sm.emissiveIntensity,
                side: sm.side, transparent: sm.transparent, opacity: sm.opacity,
              });
              // ラベル（絵柄が貼られる面）は反射を抑えて、デザインの色味が見えるようにする
              const isLabel = o.name.indexOf("label") === 0;
              if (isLabel) { pm.metalness = Math.min(sm.metalness, 0.1); pm.roughness = Math.max(sm.roughness, 0.55); }
              pm.clearcoat = isLabel ? 0.2 : 1;
              pm.clearcoatRoughness = o.name.indexOf("cap") === 0 ? 0.25 : isLabel ? 0.3 : 0.04;
              pm.envMapIntensity = isLabel ? 0.45 : 1.0;
              pm.needsUpdate = true;
              o.material = pm;
            }
          }

          console.log("mesh:", o.name, o.material);
        }
      });

      const bottleGroup = new THREE.Group();
      bottleGroup.name = "bottleGroup";
      bottleGroup.add(root);
      scene.add(bottleGroup);
      window.bottleGroup = bottleGroup;

      reshapeBottleGeometry(root);
      normalizeAndCenterModel(root, { targetHeight: 6 });

      bottleMeshes = pickBottlePartsFromScene(root);
      bottleMesh = bottleMeshes[0] || null;

      if (!bottleMeshes.length) {
        showErrorMessage("ボトルメッシュが見つかりません");
        return;
      }

      if (bottleMesh) {
        bottleMesh.geometry.computeVertexNormals();

        const material = Array.isArray(bottleMesh.material) ? bottleMesh.material[0] : bottleMesh.material;
        if (material && material.map) {
          originalBottleTexture = material.map.clone();
          improveTextureQuality(originalBottleTexture);
        }
      }

      isLoaded = true;
      hideLoading();

      updateBottleTextureFromSelections(true);
    },
    undefined,
    (err) => {
      console.error("GLB読み込みエラー:", err);
      showErrorMessage("GLBの読み込みに失敗しました。コンソールを確認してください。");
    }
  );
}


// 参照ボトル画像（スパークリング型：細身・長いなで肩・長い首）の輪郭に合わせてGLBの形状を変形する
// UVは変えないので、ラベル/キャップのテクスチャ割り当てはそのまま使える
function reshapeBottleGeometry(root) {
  const H = 0.316;
  const interp = (pts, t) => {
    if (t <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (t <= pts[i][0]) {
        const a = pts[i - 1], b = pts[i];
        return a[1] + ((t - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
      }
    }
    return pts[pts.length - 1][1];
  };
  const OLD_R = [[0, .036], [.038, .042], [.47, .042], [.5, .040], [.575, .032], [.60, .030], [.687, .021], [.76, .016], [.80, .015], [1, .0145]];
  const Y_MAP = [[0, 0], [.038, .03], [.47, .52], [.60, .745], [.687, .79], [1, 1]];
  const NEW_R = [[0, .07], [.03, .109], [.04, .111], [.25, .111], [.375, .109], [.437, .104], [.4985, .0915], [.56, .0754], [.59, .0677], [.62, .0615], [.65, .0546], [.683, .049], [.714, .0446], [.745, .0423], [.79, .0408], [.837, .049], [.868, .0477], [.9, .0454], [.93, .0415], [.97, .040], [1, .032]].map((p) => [p[0], p[1] * H]);
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const yo = pos.getY(i) / H;
      const yn = interp(Y_MAP, yo);
      const ro = interp(OLD_R, yo);
      const k = interp(NEW_R, yn) / ro;
      pos.setXYZ(i, pos.getX(i) * k, yn * H, pos.getZ(i) * k);
    }
    pos.needsUpdate = true;
    o.geometry.computeVertexNormals();
    o.geometry.computeBoundingBox();
    o.geometry.computeBoundingSphere();
  });
}

// モデルを原点センタリング＆高さ規格化
function normalizeAndCenterModel(object3D, { targetHeight } = {}) {
  const box = new THREE.Box3().setFromObject(object3D);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  if (size.y > 0) {
    const s = targetHeight / size.y;
    object3D.scale.setScalar(s);

    const box2 = new THREE.Box3().setFromObject(object3D);
    const center2 = box2.getCenter(new THREE.Vector3());
    object3D.position.sub(center2);
  } else {
    object3D.position.sub(center);
  }
}

// ボトルメッシュを取得する関数
function pickBottlePartsFromScene(root) {
  const meshes = [];

  root.traverse((o) => {
    if (o.isMesh) {
      meshes.push(o);
    }
  });

  return meshes;
}

// ファイルアップロード、リセット、保存ボタンのイベントリスナーを設定
function setupEventListeners() {
  const fileInput = document.getElementById("labelUpload");
  console.log("[setupEventListeners] fileInput:", fileInput);
  if (fileInput) {
    fileInput.addEventListener("change", handleFileUpload);
  }

  const capRadios = document.querySelectorAll('input[name="cap-color"]');
  const labelRadios = document.querySelectorAll('input[name="label-color"]');
  capRadios.forEach((r) => r.addEventListener("change", () => updateBottleTextureFromSelections(false)));
  labelRadios.forEach((r) => r.addEventListener("change", () => updateBottleTextureFromSelections(false)));

  const resetBtn = document.getElementById("resetBtn");
  if (resetBtn) {
    resetBtn.addEventListener("click", resetDesign);
  }

  const saveBtn = document.getElementById("saveBtn");
  if (saveBtn) {
    saveBtn.addEventListener("click", saveImage);
  }

  function handleFileUpload(event) {
    console.log("[handleFileUpload] change event:", event);
    const file = event.target.files[0];
    console.log("[handleFileUpload] selected file:", file);
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showMessage("画像ファイルを選択してください。", "error");
      return;
    }

    const reader = new FileReader();
    reader.onload = function (e) {
      console.log("[handleFileUpload] FileReader onload, result length:", e.target.result && e.target.result.length);
      const img = new Image();
      img.onload = function () {
        console.log("[handleFileUpload] 画像読み込み完了:", img.width, "x", img.height);

        uploadedOverlayImage = img;
        console.log("[handleFileUpload] uploadedOverlayImage set. call updateBottleTextureFromSelections()");
        updateBottleTextureFromSelections(false);

        showUploadPreview(img);
        showMessage("画像がボトルに適用されました。", "success");
      };
      img.onerror = function () {
        console.error("画像の読み込みに失敗しました");
        showMessage("画像の読み込みに失敗しました。", "error");
      };
      img.src = e.target.result;
    };
    reader.onerror = function () {
      console.error("ファイルの読み込みに失敗しました");
      showMessage("ファイルの読み込みに失敗しました。", "error");
    };
    reader.readAsDataURL(file);
  }

  function resetDesign() {
    const ok = window.confirm("初期状態にリセットします。よろしいですか？");
    if (!ok) return;

    const fileInput = document.getElementById("labelUpload");
    if (fileInput) {
      fileInput.value = "";
    }

    const previewEl = document.getElementById("uploadPreview");
    if (previewEl) {
      previewEl.innerHTML = "";
      previewEl.className = "upload-preview empty";
    }

    uploadedOverlayImage = null;
    labelTexture = null;

    const capGold = document.getElementById("cap-gold");
    const labelBlack = document.getElementById("label-black");

    if (capGold) capGold.checked = true;
    if (labelBlack) labelBlack.checked = true;

    syncRadioActiveState();
    updateBottleTextureFromSelections(true);

    showMessage("デザインがリセットされました。", "success");
  }

  function saveImage() {
    if (!isLoaded) {
      showMessage("ボトルの読み込みが完了していません。", "error");
      return;
    }

    const originalSize = renderer.getSize(new THREE.Vector2());
    const scale = 2;
    renderer.setSize(originalSize.x * scale, originalSize.y * scale);

    renderer.render(scene, camera);

    const link = document.createElement("a");
    link.download = "champagne_bottle_design.png";
    link.href = renderer.domElement.toDataURL("image/png");
    link.click();

    renderer.setSize(originalSize.x, originalSize.y);
    onWindowResize();

    showMessage("完成イメージが保存されました。", "success");
  }
}

function syncRadioActiveState() {
  const radioItems = document.querySelectorAll(".control__radio-item");
  if (!radioItems || radioItems.length === 0) return;

  radioItems.forEach((item) => {
    const input = item.querySelector('input[type="radio"]');
    if (input && input.checked) {
      item.classList.add("is-active");
    } else {
      item.classList.remove("is-active");
    }
  });
}

// 現在のラジオ選択からテクスチャ適用
// forceDefaultOnEmpty = true の場合、未選択時はデフォルト画像を適用
async function updateBottleTextureFromSelections(forceDefaultOnEmpty = false) {
  const currentVersion = ++textureUpdateVersion;

  const cap = getSelectedValue("cap-color");
  const label = getSelectedValue("label-color");

  console.log("[updateBottleTextureFromSelections]", {
    cap,
    label,
    forceDefaultOnEmpty,
    uploadedOverlayImage,
    currentVersion,
  });

  const bothSelected = Boolean(cap && label);

  try {
    let baseImg = null;

    if (!bothSelected) {
      if (!forceDefaultOnEmpty) {
        console.log("[updateBottleTextureFromSelections] bothSelected is false and no forceDefault");
        return;
      }
      baseImg = await loadImage("/bottle-maker/assets/textures/default.png");
    } else {
      baseImg = await loadBaseTemplateImage(cap, label);
    }

    if (currentVersion !== textureUpdateVersion) {
      console.log("[updateBottleTextureFromSelections] stale after base load:", currentVersion);
      return;
    }

    const composedTexture = await composeCanvasTexture(baseImg, uploadedOverlayImage);

    if (currentVersion !== textureUpdateVersion) {
      console.log("[updateBottleTextureFromSelections] stale after compose:", currentVersion);
      disposeTextureSafely(composedTexture);
      return;
    }

    applyTextureToBottle(composedTexture);

    if (uploadedOverlayImage) {
      showUploadPreview(uploadedOverlayImage);
    } else {
      showUploadPreview(baseImg);
    }

    console.log("[updateBottleTextureFromSelections] applyTextureToBottle called");
  } catch (err) {
    console.error("テクスチャ合成に失敗:", err);

    if (currentVersion !== textureUpdateVersion) return;

    showMessage("テクスチャの読み込みに失敗しました。", "error");
  }
}

// nameで指定したラジオの選択値を返す（なければ空文字）
function getSelectedValue(name) {
  const el = document.querySelector(`input[name="${name}"]:checked`);
  return el ? el.value : "";
}

// cap, label の value からテクスチャファイルパスを作成
function buildBaseTexturePath(capValue, labelValue) {
  const cap = capValue.replace(/^cap-/, "");
  const label = labelValue.replace(/^label-/, "");
  const path = `/bottle-maker/assets/textures/${cap}-${label}.png`;
  console.log("[buildBaseTexturePath] capValue:", capValue, "labelValue:", labelValue, "→", path);
  return path;
}

// ベースのUV展開図画像を読み込む
function loadBaseTemplateImage(capValue, labelValue) {
  const path = buildBaseTexturePath(capValue, labelValue);
  return loadImage(path).catch((err) => {
    console.warn("指定のベーステクスチャが見つかりません。フォールバックします:", path, err);
    return loadImage("/bottle-maker/assets/textures/gold-black.png");
  });
}

// 汎用画像ローダ（Image要素を返す）
function loadImage(src) {
  console.log("[loadImage] start load:", src);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      console.log("[loadImage] loaded:", src, img.width, "x", img.height);
      resolve(img);
    };
    img.onerror = (e) => {
      console.error("[loadImage] error:", src, e);
      reject(e);
    };
    img.src = src;
  });
}

// ベース画像とオーバーレイ画像からCanvasベースのThree.Textureを生成
async function composeCanvasTexture(baseImg, overlayImg) {
  const canvas = document.createElement("canvas");
  canvas.width = baseImg.naturalWidth || baseImg.width;
  canvas.height = baseImg.naturalHeight || baseImg.height;
  const ctx = canvas.getContext("2d");

  console.log("[composeCanvasTexture] canvas size:", canvas.width, "x", canvas.height, "overlayImg:", overlayImg);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(baseImg, 0, 0, canvas.width, canvas.height);

  // 展開図左上の白い円 = ボトルの底。ガラスの底（くぼみ）らしい濃い緑のグラデーションで塗る
  (function paintBottleBottom() {
    const k = canvas.width / 1024;
    const cx = 59 * k, cy = 61 * k, R = 49 * k;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, "#102a20");
    g.addColorStop(0.3, "#1c4533");
    g.addColorStop(0.55, "#0b1d15");
    g.addColorStop(0.82, "#2b5a44");
    g.addColorStop(0.93, "#12291e");
    g.addColorStop(1, "#06110b");
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    // くぼみの中心の小さな照り
    const h = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.25, 0, cx - R * 0.25, cy - R * 0.25, R * 0.35);
    h.addColorStop(0, "rgba(180,230,200,0.35)");
    h.addColorStop(1, "rgba(180,230,200,0)");
    ctx.fillStyle = h;
    ctx.fill();
    ctx.restore();
  })();

  if (overlayImg) {
    // A4横(297x210mm)のデザイン全体を、ラベル領域（貼り合わせ箇所・ネックシールの凹みを含む）へ
    // 縦横比そのままではなく領域いっぱいに合わせて貼る。上辺中央の凹みはラベルの外形でクリップ。
    const r = OVERLAY_REGION;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x + NOTCH.x1, r.y);
    ctx.lineTo(r.x + NOTCH.xm, r.y + NOTCH.depth);
    ctx.lineTo(r.x + NOTCH.x2, r.y);
    ctx.lineTo(r.x + r.width, r.y);
    ctx.lineTo(r.x + r.width, r.y + r.height);
    ctx.lineTo(r.x, r.y + r.height);
    ctx.closePath();
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    // 上端のネックシール帯（縞）はボトルのネックシールの下に隠れるため切り落とし、
    // ピンクの上辺をラベル上辺に合わせて、ネックシールの丸い凹みとV字の凹みを重ねる
    const iw = overlayImg.naturalWidth || overlayImg.width;
    const ih = overlayImg.naturalHeight || overlayImg.height;
    const cropTop = ih * OVERLAY_CROP_TOP;
    ctx.drawImage(overlayImg, 0, cropTop, iw, ih - cropTop, r.x, r.y, r.width, r.height);
    ctx.restore();
  }

  const texture = new THREE.Texture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.flipY = false;
  improveTextureQuality(texture);
  texture.needsUpdate = true;

  console.log("[composeCanvasTexture] texture ready");
  return texture;
}

// ボトルへテクスチャを適用（GLB 内の全メッシュに同じ展開図テクスチャを割り当て）
function applyTextureToBottle(texture) {
  if (!bottleMeshes.length) {
    console.error("ボトルメッシュが見つかりません");
    return;
  }

  const disposedMaps = new Set();

  bottleMeshes.forEach((mesh) => {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    materials.forEach((material) => {
      if (!material) return;

      const prevMap = material.map;
      if (prevMap && prevMap !== texture && !disposedMaps.has(prevMap)) {
        disposedMaps.add(prevMap);
        disposeTextureSafely(prevMap);
      }

      material.map = texture;
      applyMaterialSettings(material);
      material.needsUpdate = true;
    });

    mesh.visible = true;
  });

  labelTexture = texture;
}

function disposeTextureSafely(texture) {
  if (!texture) return;
  if (originalBottleTexture && texture === originalBottleTexture) return;
  try {
    texture.dispose();
  } catch (e) {
    console.warn("texture dispose failed:", e);
  }
}

// アップロード画像のプレビュー表示
function showUploadPreview(img) {
  const preview = document.getElementById("uploadPreview");
  if (!preview) return;

  preview.innerHTML = "";

  const previewImg = document.createElement("img");
  previewImg.src = img.src;
  previewImg.alt = "preview";

  preview.appendChild(previewImg);
  preview.className = "upload-preview";
}

// エラーメッセージをshowMessageに指定する関数
function showErrorMessage(message) {
  const loadingIndicator = document.getElementById("loadingIndicator");
  if (loadingIndicator) {
    loadingIndicator.innerHTML = `<span style="color: #e53e3e;">${message}</span>`;
  }

  showMessage(message, "error");
}

// メッセージを表示する関数
function showMessage(message, type) {
  const existingMessages = document.querySelectorAll(".success, .error");
  existingMessages.forEach((el) => el.remove());

  const messageDiv = document.createElement("div");
  messageDiv.className = type;
  messageDiv.textContent = message;

  const controlsSection = document.querySelector(".controls-section");
  if (controlsSection) {
    controlsSection.appendChild(messageDiv);
  }

  setTimeout(() => {
    if (messageDiv.parentNode) {
      messageDiv.remove();
    }
  }, 3000);
}

// ローディングの非表示関数
function hideLoading() {
  const loadingIndicator = document.getElementById("loadingIndicator");
  if (loadingIndicator) {
    loadingIndicator.style.display = "none";
  }
}

// カメラのアスペクト比、レンダラーのサイズを決定
function onWindowResize() {
  const container = document.getElementById("bottleContainer");
  if (!container || !camera || !renderer) return;

  const width = container.clientWidth;
  const height = container.clientHeight;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}


// ===== LEDライト（ボトル底から光る）=====
// mode: "off" | "solid"（単色, hex指定） | "rainbow"（自動で色が変化） | "flash"（7色の点滅）
const LED_COLORS = ["#ff2d3d", "#2d6bff", "#2dff6b", "#2de6ff", "#b13dff", "#ff4fd8", "#ffd23d"];
const ledState = { mode: "off", hex: "#2d6bff", objs: null };
window.LED_COLORS = LED_COLORS;
window.setBottleLed = function (mode, hex) {
  ledState.mode = mode || "off";
  if (hex) ledState.hex = hex;
  if (ledState.mode === "off" && ledState.objs) ledState.objs.group.visible = false;
};
function ensureLed() {
  if (ledState.objs || typeof scene === "undefined" || !scene) return ledState.objs;
  const mk = () => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.35, "rgba(255,255,255,0.45)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  };
  const tex = mk();
  const sprite = (sx, sy, y, op) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: op }));
    m.scale.set(sx, sy, 1);
    m.position.set(0, y, 0);
    return m;
  };
  const group = new THREE.Group();
  const light = new THREE.PointLight(0xffffff, 3, 9, 1.4);
  light.position.set(0, -2.4, 0);
  const lightMid = new THREE.PointLight(0xffffff, 1.2, 8, 1.6);
  lightMid.position.set(0, -1.0, 0.6);
  const halo = sprite(3.4, 7.4, 0, 0.35); // ボトル全体のにじみ
  const base = sprite(3.0, 2.6, -2.7, 0.9); // 底の発光
  const floor = sprite(5.5, 1.6, -3.0, 0.6);
  group.add(light, lightMid, halo, base, floor);
  group.visible = false;
  scene.add(group);
  ledState.objs = { group, light, lightMid, halo, base, floor };
  return ledState.objs;
}
function updateLed(t) {
  if (ledState.mode === "off") return;
  const o = ensureLed();
  if (!o) return;
  o.group.visible = true;
  const col = new THREE.Color();
  let k = 1;
  if (ledState.mode === "rainbow") col.setHSL((t * 0.08) % 1, 1, 0.55);
  else if (ledState.mode === "flash") {
    const i = Math.floor(t / 0.7) % LED_COLORS.length;
    col.set(LED_COLORS[i]);
    k = 0.25 + 0.75 * Math.max(0, Math.sin(((t % 0.7) / 0.7) * Math.PI));
  } else col.set(ledState.hex);
  o.light.color.copy(col);
  o.lightMid.color.copy(col);
  o.light.intensity = 3.2 * k;
  o.lightMid.intensity = 1.2 * k;
  [o.halo, o.base, o.floor].forEach((sp) => sp.material.color.copy(col));
  o.halo.material.opacity = 0.35 * k;
  o.base.material.opacity = 0.9 * k;
  o.floor.material.opacity = 0.6 * k;
}

// アニメーション
function animate() {
  requestAnimationFrame(animate);

  rotationX += (targetRotationX - rotationX) * 0.1;
  rotationY += (targetRotationY - rotationY) * 0.1;

  if (window.bottleGroup) {
    window.bottleGroup.rotation.x = rotationX;
    window.bottleGroup.rotation.y = rotationY;
  }

  updateLed(performance.now() / 1000);
  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

// デフォルト画像を読み込んで適用する関数
function loadDefaultImage() {
  updateBottleTextureFromSelections(true);
}

/* --------------------------------------------------------------------- 
Web制作観点から必要な処理（のちに切り分け）
-----------------------------------------------------------------------*/

if (100000000 < window.innerWidth) {
  setupSwiperNoSwiping();
  window.mySwiper = new Swiper(".swiper", {
    loop: true,
    noSwiping: true,
    noSwipingClass: "swiper-no-swiping",
    pagination: {
      el: ".swiper-pagination",
    },
    centeredSlides: true,
    navigation: {
      nextEl: ".swiper-button-next",
      prevEl: ".swiper-button-prev",
    },
    scrollbar: {
      el: ".swiper-scrollbar",
    },
    slidesPerView: 1.2,
  });
}

// スライドを操作中のUI要素で無効化
function setupSwiperNoSwiping() {
  const targets = document.querySelectorAll(".control__btn-box, .control__radio-item");
  if (!targets || targets.length === 0) return;

  targets.forEach((el) => el.classList.add("swiper-no-swiping"));

  const disableSwipe = () => {
    if (window.mySwiper) {
      window.mySwiper.allowTouchMove = false;
    }
  };
  const enableSwipe = () => {
    if (window.mySwiper) {
      window.mySwiper.allowTouchMove = true;
    }
  };

  targets.forEach((el) => {
    el.addEventListener("pointerdown", disableSwipe);
    el.addEventListener("pointerup", enableSwipe);
    el.addEventListener("pointercancel", enableSwipe);
    el.addEventListener("mouseleave", enableSwipe);
    el.addEventListener("touchstart", disableSwipe, { passive: true });
    el.addEventListener("touchend", enableSwipe);
    el.addEventListener("touchcancel", enableSwipe);
    el.addEventListener("mousedown", disableSwipe);
    el.addEventListener("mouseup", enableSwipe);
  });
}