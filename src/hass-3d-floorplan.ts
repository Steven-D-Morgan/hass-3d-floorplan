import { LitElement, html, TemplateResult, css, PropertyValues, CSSResultGroup, render } from 'lit';
import { property, customElement, state } from 'lit/decorators.js';
import { HomeAssistant, LovelaceCardEditor, fireEvent } from './ha';
import './editor';
import { HassEntity } from 'home-assistant-js-websocket';
import { createConfigArray, createObjectGroupConfigArray, getLovelace } from './helpers';
import type { Hass3dFloorplanConfig } from './types';
import { CARD_VERSION } from './const';
import { localize } from './localize/localize';

import * as TWEEN from '@tweenjs/tween.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Sky } from 'three/examples/jsm/objects/Sky';
import { Object3D } from 'three';
import '../elements/button';


console.info(
  `%c  HASS-3D-FLOORPLAN \n%c  ${localize('common.version')} ${CARD_VERSION}    `,
  'color: orange; font-weight: bold; background: black',
  'color: white; font-weight: bold; background: dimgray',
);


(window as any).customCards = (window as any).customCards || [];
(window as any).customCards.push({
  type: 'hass-3d-floorplan',
  name: 'HASS 3D Floorplan',
  preview: true,
  description: 'Interactive 3D floorplan card for Home Assistant',
});

const GSTATIC_DRACO_FALLBACK = 'https://www.gstatic.com/draco/versioned/decoders/1.5.6/';

export function _defaultDracoDecoderPath(): string {
  try {
    const metaUrl = (import.meta as any)?.url as string | undefined;
    if (metaUrl) {
      const clean = metaUrl.split('?')[0].split('#')[0];
      return new URL('./', clean).toString();
    }
  } catch (_e) {
    void 0;
  }
  return GSTATIC_DRACO_FALLBACK;
}

class ModelSource {
  public static OBJ = 0;
  public static GLB = 1;
}


@customElement('hass-3d-floorplan')
export class Hass3dFloorplan extends LitElement {
  private _scene?: THREE.Scene;
  private _camera?: THREE.PerspectiveCamera;
  private _renderer?: THREE.WebGLRenderer;
  private _levelbar?: HTMLElement;
  private _zoombar?: HTMLElement;
  private _selectionbar?: HTMLElement;
  private _controls?: OrbitControls;
  private _hemiLight?: THREE.HemisphereLight;
  private _modelX?: number;
  private _modelY?: number;
  private _modelZ?: number;
  private _to_animate: boolean;
  private _bboxmodel: THREE.Object3D;
  private _levels: THREE.Object3D[];
  private _displaylevels: boolean[];
  private _zoom: any[];
  private _selectedlevel: number;
  private _states?: string[];
  private _color?: number[][];
  private _raycasting: THREE.Object3D[];
  private _raycastinglevels: THREE.Object3D[][];
  private _initialmaterial?: THREE.Material[][];
  private _clonedmaterial?: THREE.Material[][];
  private _selectedmaterial?: THREE.Material;
  private _initialobjectmaterials: { [key: string]: THREE.Material };
  private _selectedobjects: string[];
  private _selectionModeEnabled: boolean;
  private _brightness?: number[];
  private _lights?: string[];
  private _rooms?: string[];
  private _sprites?: string[];
  private _icons?: string[];
  private _iconurls?: string[];
  private _screens?: string[];
  private _screenurls?: string[];
  private _screenRefreshTimers?: Array<number | null>;
  private _screenRefreshIntervals?: number[];
  private _canvas?: HTMLCanvasElement[];
  private _unit_of_measurement?: string[];
  private _text?: string[];
  private _spritetext?: string[];
  private _objposition: number[][];
  private _slidingdoorposition: THREE.Vector3[][];
  private _objects_to_rotate: THREE.Group[];
  private _pivot: THREE.Vector3[];
  private _degrees: number[];
  private _axis_for_door: THREE.Vector3[];
  private _axis_to_rotate: string[];
  private _round_per_seconds: number[];
  private _rotation_state: number[];
  private _rotation_current_speed: number[];
  private _rotation_ramp: number[];
  private _rotation_index: number[];
  private _animated_transitions: any[];
  private _curtainpanes: Array<null | {
    left: THREE.Object3D;
    right: THREE.Object3D;
    leftOrig: THREE.Vector3;
    rightOrig: THREE.Vector3;
    axis: 'x' | 'z';
  }>;
  private _positionoriginals: Array<null | THREE.Vector3[]>;
  private _positionvalues: Array<null | { x: number; y: number; z: number }>;
  private _clock?: THREE.Clock;
  private _slidingdoor: THREE.Group[];
  private _overlay_entity: string;
  private _overlay_state: string;

  private _firstcall?: boolean;
  private _resizeTimeout?: number;
  private _resizeObserver: ResizeObserver;
  private _visibilityObserver?: IntersectionObserver;
  private _isOffscreen: boolean;
  private _documentVisibilityListener: EventListener;
  private _performActionListener: EventListener;
  private _clickStart?: number;
  private _mousedownEventListener: EventListener;
  private _mousemoveEventListener: EventListener;
  private _longpressTimeout: any;
  private _mouseupEventListener: EventListener;
  private _currentIntersections: THREE.Intersection[];
  private _swipeStart: { x: number; y: number; t: number; entityIdx: number } | null;
  private _changeListener: EventListener;
  private _cardObscured: boolean;
  private _card?: HTMLElement;
  private _content?: HTMLElement;
  private _modeltype?: ModelSource;
  private _config!: Hass3dFloorplanConfig;
  private _configArray: Hass3dFloorplanConfig[] = [];
  private _object_ids?: Hass3dFloorplanConfig[] = [];
  private _overlay: HTMLDivElement;
  private _hass?: HomeAssistant;
  private _position: number[];
  private _card_id: string;
  private _ambient_light: any;
  private _torch: THREE.DirectionalLight;
  private _torchTarget: THREE.Object3D;
  private _sky: Sky;
  private _sun: THREE.DirectionalLight;
  _helper: THREE.DirectionalLightHelper;
  private _modelready: boolean;
  private _maxtextureimage: number;
  private _availableshadows: number;
  private _shadowLightCount: number;
  private _tearingDown: boolean;
  private _dracoLoader?: DRACOLoader;

  constructor() {
    super();

    this._clickStart = null;
    this._initialobjectmaterials = {};
    this._selectedobjects = [];

    this._cardObscured = false;
    this._resizeObserver = new ResizeObserver(() => {
      this._resizeCanvasDebounce();
    });
    this._performActionListener = (evt) => {
      this._performAction(evt);
    };
    this._mousedownEventListener = (evt) => this._mousedownEvent(evt);
    this._mousemoveEventListener = (evt) => this._mousemoveEvent(evt);
    this._mouseupEventListener = (evt) => {
      if (this._longpressTimeout) {
        clearTimeout(this._longpressTimeout);
        this._longpressTimeout = null;
      }

      if (this._swipeStart) {
        const dx = this._pointerX(evt) - this._swipeStart.x;
        const dy = this._pointerY(evt) - this._swipeStart.y;
        const dt = Date.now() - this._swipeStart.t;
        const entityIdx = this._swipeStart.entityIdx;
        this._swipeStart = null;
        if (this._controls) {
          this._controls.enabled = this._config.lock_camera != 'yes';
        }
        const dir = this._classifySwipe(dx, dy, dt);
        if (dir) {
          const entity = this._config.entities[entityIdx];
          const action =
            dir === 'left'
              ? entity.swipe_left_action
              : dir === 'right'
              ? entity.swipe_right_action
              : dir === 'up'
              ? entity.swipe_up_action
              : entity.swipe_down_action;
          if (action) {
            this._dispatchAction(action, entity, []);
            this._clickStart = null;
            return;
          }
        }
      }

      if (this._clickStart && Date.now() - this._clickStart < 200) {
        if (this._config.click == 'yes' || this._selectionModeEnabled) {
          this._firEvent(evt);
        }
      }

      this._clickStart = null;
    };
    this._changeListener = () => {
      if (this._clickStart && Date.now() - this._clickStart > 200) {
        this._clickStart = null;
      }
      this._render();
    };
    this._isOffscreen = false;
    this._documentVisibilityListener = () => this._updateVisibilityState();
    this._card_id = 'ha-card-1';

    this._log('New Card');
  }

  private _log(...args: any[]): void {
    if (this._config && this._config.debug == 'yes') {
      console.log(...args);
    }
  }

  public connectedCallback(): void {
    super.connectedCallback();

    if (this._modelready) {
      if (this._ispanel() || this._issidebar()) {
        this._resizeObserver.observe(this._card);
      }
      this._startVisibilityWatch();

      if (this._to_animate) {
        this._clock = new THREE.Clock();
        this._renderer.setAnimationLoop(() => this._animationLoop());
      }

      if (this._ispanel() || this._issidebar()) {
        this._resizeCanvas();
      }
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();

    this._resizeObserver.disconnect();
    this._stopVisibilityWatch();

    if (this._modelready) {
      if (this._to_animate) {
        this._clock = null;
        this._renderer.setAnimationLoop(null);
      }
    }
  }

  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import('./editor');
    return document.createElement('hass-3d-floorplan-editor');
  }

  public static getStubConfig(hass: HomeAssistant, entities: string[], entitiesFallback: string[]): object {

    const entityFilter = (stateObj: HassEntity): boolean => {
      return !isNaN(Number(stateObj.state));
    };
    
    const _arrayFilter = (array: any[], conditions: Array<(value: any) => boolean>, maxSize: number) => {
      if (!maxSize || maxSize > array.length) {
        maxSize = array.length;
      }

      
      const filteredArray: any[] = [];

      for (let i = 0; i < array.length && filteredArray.length < maxSize; i++) {
        let meetsConditions = true;

        for (const condition of conditions) {
          if (!condition(array[i])) {
            meetsConditions = false;
            break;
          }
        }

        if (meetsConditions) {
          filteredArray.push(array[i]);
        }
      }

      return filteredArray;
    };

    const _findEntities = (
      hass: HomeAssistant,
      maxEntities: number,
      entities: string[],
      entitiesFallback: string[],
      includeDomains?: string[],
      entityFilter?: (stateObj: HassEntity) => boolean,
    ) => {
      const conditions: Array<(value: string) => boolean> = [];

      if (includeDomains?.length) {
        
        conditions.push((eid) => includeDomains!.includes(eid.split('.')[0]));
      }

      if (entityFilter) {
        conditions.push((eid) => hass.states[eid] && entityFilter(hass.states[eid]));
      }

      const entityIds = _arrayFilter(entities, conditions, maxEntities);

      if (entityIds.length < maxEntities && entitiesFallback.length) {
        const fallbackEntityIds = _findEntities(
          hass,
          maxEntities - entityIds.length,
          entitiesFallback,
          [],
          includeDomains,
          entityFilter,
        );

        entityIds.push(...fallbackEntityIds);
      }

      return entityIds;
    };

    

    let includeDomains = ['binary_sensor'];
    let maxEntities = 2;

    let foundEntities = _findEntities(hass, maxEntities, entities, entitiesFallback, includeDomains);

    const url = new URL(import.meta.url);
    let asset = url.pathname.split('/').pop();
    let path = url.pathname.replace(asset, '');

    if (path.includes('hacsfiles')) {
      path = '/local/community/hass-3d-floorplan/';
    }

    const conf = {
      path: path,
      name: 'Home',
      objfile: 'home.glb',
      lock_camera: 'no',
      header: 'yes',
      click: 'no',
      overlay: 'no',
      backgroundColor: '#aaaaaa',
      hideLevelsMenu: 'no',
      globalLightPower: '0.8',
      shadow: 'no',
      extralightmode: 'no',
      show_axes: 'no',
      sky: 'no',
      overlay_bgcolor: 'transparent',
      overlay_fgcolor: 'black',
      overlay_alignment: 'top-left',
      overlay_width: '33',
      overlay_height: '20',
      north: { x: 0, z: -1 },
      camera_position: { x: 609.3072605703628, y: 905.5330092468828, z: 376.66437610591277 },
      camera_rotate: { x: -1.0930244719682243, y: 0.5200808414019678, z: 0.7648717152512469 },
      camera_target: { x: 37.36890424945437, y: 18.64464320782064, z: -82.55051697031719 },
      object_groups: [
        {
          object_group: 'RoundTable',
          objects: [{ object_id: 'Round_table_1' }, { object_id: 'Round_table_2' }, { object_id: 'Round_table_3' }],
        },
        {
          object_group: 'EntranceDoor',
          objects: [{ object_id: 'Door_9' }, { object_id: 'Door_7' }, { object_id: 'Door_5' }],
        },
      ],
      entities: [],
    };

    let totalentities = 0;

    if (foundEntities[0]) {
      conf.entities.push({
        entity: foundEntities[0],
        type3d: 'door',
        object_id: '<EntranceDoor>',
        door: { doortype: 'swing', direction: 'inner', hinge: 'Door_3', percentage: '90' },
      });
      totalentities += 1;
    }
    if (foundEntities[1]) {
      conf.entities.push({
        entity: foundEntities[1],
        type3d: 'hide',
        object_id: '<RoundTable>',
        hide: { state: 'off' },
      });
      totalentities += 1;
    }

    includeDomains = ['light'];
    maxEntities = 1;

    let foundLights = _findEntities(hass, maxEntities, entities, entitiesFallback, includeDomains);

    if (foundLights[0]) {
      conf.entities.push({
        entity: foundLights[0],
        type3d: 'light',
        object_id: 'Bowl_2',
        light: { lumens: '800' },
      });
      totalentities += 1;
    }

    if (totalentities == 0) {
      conf.entities.push({
        entity: '',
      });
    }

    return conf;
  }

  
  
  
  @state() private config!: Hass3dFloorplanConfig;

  
  public setConfig(config: Hass3dFloorplanConfig): void {
    
    this._log('hass-3d-floorplan: Set Config Start');

    if (!config) {
      throw new Error(localize('common.invalid_configuration'));
    }

    const invalid = localize('common.invalid_configuration');
    if (!config.path || config.path.trim() === '') {
      throw new Error(invalid + ': "path" is required');
    }
    if (!config.objfile || config.objfile.trim() === '') {
      throw new Error(invalid + ': "objfile" is required');
    }
    const ext = config.objfile.split('?')[0].split('.').pop();
    if (ext !== 'obj' && ext !== 'glb') {
      throw new Error(invalid + ': "objfile" must be a .obj or .glb file');
    }

    this._config = config;
    this._configArray = createConfigArray(this._config);
    this._object_ids = createObjectGroupConfigArray(this._config);
    this._initialmaterial = [];
    this._clonedmaterial = [];
    let i = 0;

    this._selectionModeEnabled = this._config.selectionMode === 'yes';

    this._object_ids.forEach((entity) => {
      this._initialmaterial.push([]);
      this._clonedmaterial.push([]);

      entity.objects.forEach(() => {
        this._initialmaterial[i].push(null);
        this._clonedmaterial[i].push(null);
      });
      i += 1;
    });

    this._log('hass-3d-floorplan: Set Config End');

    if (this._config.show_warning) {
      render(this._showWarning(localize('common.show_warning')), this._card);
      return;
    }

    if (this._config.show_error) {
      render(this._showError(localize('common.show_error')), this._card);
      return;
    }
  }

  public rerender(): void {


    if (this._content) {
      this._content.removeEventListener('dblclick', this._performActionListener);
      this._content.removeEventListener('touchstart', this._performActionListener);
      this._content.removeEventListener('keydown', this._performActionListener);
      this._content.removeEventListener('mousedown', this._mousedownEventListener);
      this._content.removeEventListener('mousemove', this._mousemoveEventListener);
      this._content.removeEventListener('mouseup', this._mouseupEventListener);
    }
    this._clearScreenRefreshTimers();
    if (this._controls) {
      this._controls.removeEventListener('change', this._changeListener);
    }

    if (this._renderer) {
      this._renderer.setAnimationLoop(null);
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
    }
    this._stopVisibilityWatch();

    this._teardownScene();

    if (this._renderer) {
      this._renderer.domElement.remove();
      this._renderer = null;
    }

    this._states = null;
    this.hass = this._hass;
    this.display3dmodel();
  }

  private _disposeMaterial(material: any): void {
    if (!material) return;
    const maps = [
      'map',
      'lightMap',
      'aoMap',
      'emissiveMap',
      'bumpMap',
      'normalMap',
      'specularMap',
      'envMap',
      'alphaMap',
      'roughnessMap',
      'metalnessMap',
    ];
    maps.forEach((key) => {
      if (material[key] && material[key].dispose) material[key].dispose();
    });
    if (material.dispose) material.dispose();
  }

  private _teardownScene(): void {
    this._tearingDown = true;
    try {
      if (this._scene) {
        this._scene.traverse((obj: any) => {
          if (obj.geometry && obj.geometry.dispose) obj.geometry.dispose();
          if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach((m: any) => this._disposeMaterial(m));
            else this._disposeMaterial(obj.material);
          }
        });
      }
      if (this._controls && this._controls.dispose) this._controls.dispose();
      if (this._renderer) {
        this._renderer.dispose();
        this._renderer.forceContextLoss();
      }
    } catch (err) {
      console.warn('hass-3d-floorplan: scene teardown failed', err);
    } finally {
      this._tearingDown = false;
    }
  }

  private _ispanel(): boolean {

    let root: any = document.querySelector('home-assistant');
    root = root && root.shadowRoot;
    root = root && root.querySelector('home-assistant-main');
    root = root && root.shadowRoot;
    root = root && root.querySelector('app-drawer-layout partial-panel-resolver, ha-drawer partial-panel-resolver');
    root = (root && root.shadowRoot) || root;
    root = root && root.querySelector('ha-panel-lovelace');
    root = (root && root.shadowRoot) || root;
    root = root && root.querySelector('hui-root');
    root = (root && root.shadowRoot) || root;
    root = root && root.querySelector('hui-view');

    
    
    if (!root) {
      return false;
    }

    const panel: [] = root.getElementsByTagName('HUI-PANEL-VIEW');

    if (panel) {
      if (panel.length == 0) {
        return false;
      } else {
        return true;
      }
    } else {
      return false;
    }

  }

  private _issidebar(): boolean {

    let root: any = document.querySelector('home-assistant');
    root = root && root.shadowRoot;
    root = root && root.querySelector('home-assistant-main');
    root = root && root.shadowRoot;
    root = root && root.querySelector('app-drawer-layout partial-panel-resolver, ha-drawer partial-panel-resolver');
    root = (root && root.shadowRoot) || root;
    root = root && root.querySelector('ha-panel-lovelace');
    root = (root && root.shadowRoot) || root;
    root = root && root.querySelector('hui-root');
    root = (root && root.shadowRoot) || root;
    root = root && root.querySelector('hui-view');

    if (!root) {
      return false;
    }

    const sidebar: [] = root.getElementsByTagName('HUI-SIDEBAR-VIEW');

    if (sidebar) {
      if (sidebar.length == 0) {
        return false;
      } else {
        return true;
      }
    } else {
      return false;
    }
  }

  getCardSize(): number {
    this._log('Get Card Size Called');
    if (this._renderer) {
      
      return 10;
    } else {
      return 10;
    }
  }

  firstUpdated(): void {
    
    this._log('First updated start');

    this._card = this.shadowRoot.getElementById(this._card_id);
    if (this._card) {
      if (!this._content) {
        this._content = document.createElement('div');
        this._content.style.width = '100%';
        this._content.style.height = '100%';
        this._content.style.alignContent = 'center';
        this._card.appendChild(this._content);
      }

      if (!this._ispanel()) {
        const show_header = this._config.header ? this._config.header : 'yes';

        if (show_header == 'yes') {
          (this._card as any).header = this._config.name ? this._config.name : 'Floor 3d';
        } else {
          (this._card as any).header = '';
        }
      }

      if (this._content && !this._renderer) {
        this.display3dmodel();
      }

      this._log('First updated end');
    }
  }

  private _render(): void {
    
    if (this._torch) {
      this._torch.position.copy(this._camera.position);
      this._torch.rotation.copy(this._camera.rotation);
      this._camera.getWorldDirection(this._torch.target.position);
      
    }
    this._renderer.render(this._scene, this._camera);
  }

  private _getintersect(e: any): THREE.Intersection[] {
    if (!this._camera || !this._content || !this._raycasting?.length) return [];

    const width = this._content.clientWidth;
    const height = this._content.clientHeight;
    if (!width || !height) return [];

    let offsetX: number | undefined = e?.offsetX;
    let offsetY: number | undefined = e?.offsetY;

    
    if (offsetX === undefined || offsetY === undefined) {
      const touch = e?.touches?.[0] || e?.changedTouches?.[0];
      if (touch) {
        const rect = this._content.getBoundingClientRect();
        offsetX = touch.clientX - rect.left;
        offsetY = touch.clientY - rect.top;
      }
    }

    if (!Number.isFinite(offsetX) || !Number.isFinite(offsetY)) return [];

    const mouse: THREE.Vector2 = new THREE.Vector2();
    mouse.x = ((offsetX as number) / width) * 2 - 1;
    mouse.y = -((offsetY as number) / height) * 2 + 1;
    const raycaster: THREE.Raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, this._camera);

    try {
      return raycaster.intersectObjects(this._raycasting, false);
    } catch (err) {
      console.warn('hass-3d-floorplan: raycast failed', err);
      return [];
    }
  }

  private _mousedownEvent(e: any): void {
    this._currentIntersections = this._getintersect(e);
    this._clickStart = Date.now();
    this._longpressTimeout = setTimeout(() => this._longPressEvent(e), 600);

    this._swipeStart = null;
    if (this._currentIntersections.length > 0 && this._currentIntersections[0].object.name) {
      const name = this._currentIntersections[0].object.name;
      for (let i = 0; i < this._config.entities.length; i++) {
        const entity = this._config.entities[i];
        if (!this._hasSwipeAction(entity)) continue;
        const objs = this._object_ids[i] && this._object_ids[i].objects ? this._object_ids[i].objects : [];
        for (let j = 0; j < objs.length; j++) {
          if (objs[j].object_id === name) {
            this._swipeStart = {
              x: this._pointerX(e),
              y: this._pointerY(e),
              t: Date.now(),
              entityIdx: i,
            };
            if (this._controls) this._controls.enabled = false;
            return;
          }
        }
      }
    }
  }

  private _mousemoveEvent(_e: any): void {
    return;
  }

  private _hasSwipeAction(entity: Hass3dFloorplanConfig): boolean {
    return !!(
      entity.swipe_left_action ||
      entity.swipe_right_action ||
      entity.swipe_up_action ||
      entity.swipe_down_action
    );
  }

  private _pointerX(e: any): number {
    if (typeof e.clientX === 'number') return e.clientX;
    if (e.touches && e.touches[0]) return e.touches[0].clientX;
    if (e.changedTouches && e.changedTouches[0]) return e.changedTouches[0].clientX;
    return 0;
  }

  private _pointerY(e: any): number {
    if (typeof e.clientY === 'number') return e.clientY;
    if (e.touches && e.touches[0]) return e.touches[0].clientY;
    if (e.changedTouches && e.changedTouches[0]) return e.changedTouches[0].clientY;
    return 0;
  }

  private _classifySwipe(dx: number, dy: number, dt: number): 'left' | 'right' | 'up' | 'down' | null {
    const minDistance = 40;
    const maxDuration = 400;
    const ratio = 2;

    if (dt > maxDuration) return null;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const distance = Math.sqrt(absX * absX + absY * absY);
    if (distance < minDistance) return null;
    if (absX > absY * ratio) return dx > 0 ? 'right' : 'left';
    if (absY > absX * ratio) return dy > 0 ? 'down' : 'up';
    return null;
  }

  private _firEvent(e: any): void {

    const intersects = this._getintersect(e);
    if (intersects.length > 0 && intersects[0].object.name != '') {
      if (this._selectionModeEnabled) {
        this._defaultaction(intersects);
        return;
      }

      this._config.entities.forEach((entity, i) => {
        for (let j = 0; j < this._object_ids[i].objects.length; j++) {
          if (this._object_ids[i].objects[j].object_id == intersects[0].object.name) {

            if (this._config.entities[i].tap_action) {
              this._dispatchAction(this._config.entities[i].tap_action, entity, intersects);
              return;
            }
            if (this._config.entities[i].action) {
              switch (this._config.entities[i].action) {
                case 'more-info':
                  fireEvent(this, 'hass-more-info', { entityId: entity.entity });
                  break;
                case 'overlay':
                  if (this._overlay) {
                    this._setoverlaycontent(entity.entity);
                  }
                  break;
                case 'default':
                default:
                  this._defaultaction(intersects);
              }
              return;
            } else {
              this._defaultaction(intersects);
              return;
            }
          }
        }
      });
    }
  }


  private _longPressEvent(_e: any): void {
    if (this._clickStart == null) return;
    this._clickStart = null;


    const intersects = this._currentIntersections;
    this._currentIntersections = null;
    if (intersects.length > 0 && intersects[0].object.name != '') {
      this._config.entities.forEach((entity, i) => {
        for (let j = 0; j < this._object_ids[i].objects.length; j++) {
          if (this._object_ids[i].objects[j].object_id == intersects[0].object.name) {

            if (this._config.entities[i].hold_action) {
              this._dispatchAction(this._config.entities[i].hold_action, entity, intersects);
              return;
            }
            if (this._config.entities[i].long_press_action) {
              switch (this._config.entities[i].long_press_action) {
                case 'more-info':
                  fireEvent(this, 'hass-more-info', { entityId: entity.entity });
                  break;
                case 'overlay':
                  if (this._overlay) {
                    this._setoverlaycontent(entity.entity);
                  }
                  break;
                case 'default':
                default:
                  this._defaultaction(intersects);
              }
              return;
            }
          }
        }
      });
    }
  }








  private _dispatchAction(action: any, entity: Hass3dFloorplanConfig, intersects: THREE.Intersection[]): void {
    if (!action || !action.action || action.action === 'none') {
      return;
    }

    if (action.confirmation) {
      const text =
        typeof action.confirmation === 'object' && action.confirmation.text
          ? action.confirmation.text
          : `Run action "${action.action}"?`;

      if (!window.confirm(text)) {
        return;
      }
    }

    switch (action.action) {
      case 'more-info':
        fireEvent(this, 'hass-more-info', {
          entityId: action.entity || entity.entity,
        });
        return;

      case 'toggle': {
        const entityId = action.entity || entity.entity;
        if (!entityId) return;
        const domain = entityId.split('.')[0];
        this._hass.callService(domain, 'toggle', { entity_id: entityId });
        return;
      }

      case 'call-service':
      case 'perform-action': {

        const serviceName = action.service || action.perform_action;
        if (!serviceName || serviceName.indexOf('.') < 0) {
          console.warn('hass-3d-floorplan: call-service action is missing "service"', action);
          return;
        }
        const [domain, service] = serviceName.split('.');
        const data = { ...(action.service_data || action.data || {}) };
        const target = action.target || {};
        this._hass.callService(domain, service, data, target);
        return;
      }

      case 'navigate': {
        const navPath = action.navigation_path;
        if (!navPath) return;
        window.history.pushState(null, '', navPath);
        fireEvent(window, 'location-changed', { replace: false });
        return;
      }

      case 'url': {
        if (!action.url_path) return;
        window.open(action.url_path);
        return;
      }

      case 'assist': {
        fireEvent(this, 'show-dialog', {
          dialogTag: 'ha-voice-command-dialog',
          dialogImport: () => customElements.whenDefined('ha-voice-command-dialog'),
          dialogParams: { pipeline_id: action.pipeline_id, start_listening: action.start_listening },
        });
        return;
      }

      case 'fire-dom-event': {
        fireEvent(this, 'll-custom', action);
        return;
      }

      case 'overlay':
        if (this._overlay) {
          this._setoverlaycontent(entity.entity);
        }
        return;

      case 'default':
        this._defaultaction(intersects);
        return;

      default:
        console.warn('hass-3d-floorplan: unknown tap_action action "' + action.action + '"');
        this._defaultaction(intersects);
    }
  }

  private _setoverlaycontent(entity_id: string): void {
    this._overlay_entity = entity_id;
    const name = this._hass.states[entity_id].attributes['friendly_name']
      ? this._hass.states[entity_id].attributes['friendly_name']
      : entity_id;
    this._overlay.textContent = name + ': ' + this._hass.states[entity_id].state;
    this._overlay_state = this._hass.states[entity_id].state;
  }

  private _defaultaction(intersects: THREE.Intersection[]): void {
    if (intersects.length > 0 && intersects[0].object && intersects[0].object.name != '') {
      const objectName = intersects[0].object.name;

      if (getLovelace().editMode && this._config.editModeNotifications != 'no') {
        window.prompt('Object:', objectName);
      }
      this._log('Object:', objectName);

      if (this._selectionModeEnabled) {
        
        
        const object: any = intersects[0].object;
        if (!this._selectedmaterial) {
          const newMaterial: any = new THREE.MeshStandardMaterial({ color: 0x7777ff });
          this._selectedmaterial = newMaterial;
        }
        if (!this._initialobjectmaterials[objectName]) {
          this._initialobjectmaterials[objectName] = object.material;
        }
        if (this._selectedobjects.includes(objectName)) {
          this._selectedobjects = this._selectedobjects.filter((e) => e !== objectName);
          object.material = this._initialobjectmaterials[objectName];
        } else {
          this._selectedobjects.push(objectName);
          object.material = this._selectedmaterial;
        }
        this._selectedobjects = this._selectedobjects.sort();
        this._log('Selected object IDs:', this._selectedobjects);
        this._render();
        render(this._getSelectionBar(), this._selectionbar);
        return;
      }

      this._config.entities.forEach((entity, i) => {
        if (
          entity.type3d == 'light' ||
          entity.type3d == 'gesture' ||
          entity.type3d == 'camera' ||
          entity.type3d == 'color'
        ) {
          for (let j = 0; j < this._object_ids[i].objects.length; j++) {
            if (this._object_ids[i].objects[j].object_id == intersects[0].object.name) {
              if (entity.type3d == 'light') {
                this._hass.callService(entity.entity.split('.')[0], 'toggle', {
                  entity_id: entity.entity,
                });
              } else if (entity.type3d == 'gesture') {
                this._hass.callService(entity.gesture.domain, entity.gesture.service, {
                  entity_id: entity.entity,
                });
              } else if (entity.type3d == 'camera') {
                fireEvent(this, 'hass-more-info', { entityId: entity.entity });

              } else if (entity.type3d == 'color') {


                this._hass.callService(entity.entity.split('.')[0], 'toggle', {
                  entity_id: entity.entity,
                });
              }
              break;
            }
          }
        }
      });
    } else {
      const cameraData =
        'camera_position: { x: ' +
        this._camera.position.x +
        ', y: ' +
        this._camera.position.y +
        ', z: ' +
        this._camera.position.z +
        ' }\n' +
        'camera_rotate: { x: ' +
        this._camera.rotation.x +
        ', y: ' +
        this._camera.rotation.y +
        ', z: ' +
        this._camera.rotation.z +
        ' }\n' +
        'camera_target: { x: ' +
        this._controls.target.x +
        ', y: ' +
        this._controls.target.y +
        ', z: ' +
        this._controls.target.z +
        ' }';
      if (getLovelace().editMode && this._config.editModeNotifications != 'no') {
        window.prompt('YAML:', cameraData);
      }
      this._log('YAML:', cameraData);
    }
  }

  private _performAction(e: any): void {
    const intersects = this._getintersect(e);


    if (e && e.type === 'dblclick' && intersects.length > 0 && intersects[0].object.name != '') {
      const name = intersects[0].object.name;
      for (let i = 0; i < this._config.entities.length; i++) {
        const entity = this._config.entities[i];
        const objs = this._object_ids[i].objects;
        for (let j = 0; j < objs.length; j++) {
          if (objs[j].object_id == name) {
            if (entity.double_tap_action) {
              this._dispatchAction(entity.double_tap_action, entity, intersects);
              return;
            }

            break;
          }
        }
      }
    }
    this._defaultaction(intersects);
  }

  private _startVisibilityWatch(): void {
    this._stopVisibilityWatch();

    if (this._card) {
      this._visibilityObserver = new IntersectionObserver((entries) => {
        this._isOffscreen = !entries[entries.length - 1].isIntersecting;
        this._updateVisibilityState();
      });
      this._visibilityObserver.observe(this._card);
    }

    document.addEventListener('visibilitychange', this._documentVisibilityListener);
    this._updateVisibilityState();
  }

  private _stopVisibilityWatch(): void {
    if (this._visibilityObserver) {
      this._visibilityObserver.disconnect();
      this._visibilityObserver = null;
    }
    document.removeEventListener('visibilitychange', this._documentVisibilityListener);
  }

  private _updateVisibilityState(): void {
    const obscured = document.hidden || this._isOffscreen;

    if (obscured == this._cardObscured) {
      return;
    }
    this._cardObscured = obscured;

    if (this._to_animate && this._renderer) {
      if (obscured) {
        this._log('Canvas hidden; stopping animation');
        this._clock = null;
        this._renderer.setAnimationLoop(null);
      } else {
        this._log('Canvas visible again; starting animation');
        this._clock = new THREE.Clock();
        this._renderer.setAnimationLoop(() => this._animationLoop());
      }
    }
  }

  private _getZIndex(toCheck: any): string {
    let returnVal: string;

    if (toCheck == null) {
      return '0';
    }

    if (toCheck.parentNode == null) {
      return '0';
    }

    returnVal = getComputedStyle(toCheck).getPropertyValue('--dialog-z-index');
    if (returnVal == '') {
      returnVal = getComputedStyle(toCheck).getPropertyValue('z-index');
    }

    if (returnVal == '' || returnVal == 'auto') {
      if (toCheck.parentNode.constructor != null) {
        if (toCheck.parentNode.constructor.name == 'ShadowRoot') {
          return this._getZIndex(toCheck.parentNode.host);
        } else if (toCheck.parentNode.constructor.name == 'HTMLDocument') {
          return '0';
        } else {
          return this._getZIndex(toCheck.parentNode);
        }
      } else {
        returnVal = '0';
      }
    }
    return returnVal;
  }

  private _resizeCanvasDebounce(): void {
    window.clearTimeout(this._resizeTimeout);
    this._resizeTimeout = window.setTimeout(() => {
      this._resizeCanvas();
    }, 50);
  }

  private _resizeCanvas(): void {
    this._log('Resize canvas start');
    if (
      this._renderer.domElement.parentElement.clientWidth !== this._renderer.domElement.width ||
      this._renderer.domElement.parentElement.clientHeight !== this._renderer.domElement.height
    ) {
      this._camera.aspect =
        this._renderer.domElement.parentElement.clientWidth / this._renderer.domElement.parentElement.clientHeight;
      this._camera.updateProjectionMatrix();
      this._renderer.setSize(
        this._renderer.domElement.parentElement.clientWidth,
        this._renderer.domElement.parentElement.clientHeight,
        !this._issidebar(),
      );
      this._renderer.render(this._scene, this._camera);
    }
    this._log('Resize canvas end');
  }

  private _statewithtemplate(entity: Hass3dFloorplanConfig): string {
    if (this._hass.states[entity.entity]) {
      let state = this._hass.states[entity.entity].state;

      if (entity.entity_template) {
        const trimmed = entity.entity_template.trim();

        if (trimmed.substring(0, 3) === '[[[' && trimmed.slice(-3) === ']]]' && trimmed.includes('$entity')) {
          const expr = trimmed.slice(3, -3);
          try {
            const numeric = state !== '' && !isNaN(Number(state));
            state = new Function('$entity', 'return (' + expr + ');')(numeric ? Number(state) : state);
          } catch (err) {
            console.warn('hass-3d-floorplan: entity_template evaluation failed for <' + entity.entity + '>', err);
          }
        }
      }
      return state;
    } else {
      return '';
    }
  }

  private _colorsEqual(a: number[], b: number[]): boolean {
    if (!Array.isArray(a) || !Array.isArray(b)) {
      return a === b;
    }
    return a.length == b.length && a.every((value, index) => value === b[index]);
  }

  public set hass(hass: HomeAssistant) {
    try {
      
      this._hass = hass;
      if (this._config.entities) {
        if (!this._states) {
          
          this._states = [];
          this._unit_of_measurement = [];
          this._color = [];
          this._brightness = [];
          this._lights = [];
          this._rooms = [];
          this._sprites = [];
          this._icons = [];
          this._iconurls = [];
          this._screens = [];
          this._screenurls = [];
          this._screenRefreshTimers = [];
          this._screenRefreshIntervals = [];
          this._canvas = [];
          this._text = [];
          this._spritetext = [];
          this._position = [];

          this._config.entities.forEach((entity) => {
            if (hass.states[entity.entity]) {
              this._states.push(this._statewithtemplate(entity));
              this._canvas.push(null);
              if (hass.states[entity.entity].attributes['unit_of_measurement']) {
                this._unit_of_measurement.push(hass.states[entity.entity].attributes['unit_of_measurement']);
              } else {
                this._unit_of_measurement.push('');
              }
              if (entity.type3d == 'text') {
                if (entity.text.attribute) {
                  if (hass.states[entity.entity].attributes[entity.text.attribute]) {
                    this._text.push(hass.states[entity.entity].attributes[entity.text.attribute]);
                  } else {
                    this._text.push(this._statewithtemplate(entity));
                  }
                } else {
                  this._text.push(this._statewithtemplate(entity));
                }
              } else {
                this._text.push('');
              }
              if (entity.type3d == 'room') {
                this._rooms.push(entity.object_id + '_room');
                this._sprites.push(entity.object_id + '_sprites');
                if (entity.room.attribute) {
                  if (hass.states[entity.entity].attributes[entity.room.attribute]) {
                    this._spritetext.push(hass.states[entity.entity].attributes[entity.room.attribute]);
                  } else {
                    this._spritetext.push(this._statewithtemplate(entity));
                  }
                } else {
                  if (entity.room.label_text) {
                    if (entity.room.label_text == 'template') {
                      this._spritetext.push(this._statewithtemplate(entity));
                      this._unit_of_measurement.pop();
                      this._unit_of_measurement.push('');
                    } else {
                      this._spritetext.push(this._hass.states[entity.entity].state);
                    }
                  }
                }
              } else {
                this._spritetext.push('');
                this._rooms.push('');
                this._sprites.push('');
              }
              if (entity.type3d == 'cover' && hass.states[entity.entity].attributes['current_position']) {
                this._position.push(hass.states[entity.entity].attributes['current_position']);
              } else {
                this._position.push(null);
              }
              if (entity.type3d == 'light') {
                this._lights.push(entity.object_id + '_light');
              } else {
                this._lights.push('');
              }
              if (entity.type3d == 'icon') {
                this._icons.push(entity.object_id + '_icon');
                this._iconurls.push('');
              } else {
                this._icons.push('');
                this._iconurls.push('');
              }
              if (entity.type3d == 'screen') {
                this._screens.push(entity.object_id);
                this._screenurls.push('');
                this._screenRefreshTimers.push(null);
                const rawInterval = entity.screen && entity.screen.refresh_interval !== undefined
                  ? Number(entity.screen.refresh_interval)
                  : 30;
                const interval = isFinite(rawInterval) && rawInterval > 0 ? rawInterval * 1000 : 0;
                this._screenRefreshIntervals.push(interval);
              } else {
                this._screens.push('');
                this._screenurls.push('');
                this._screenRefreshTimers.push(null);
                this._screenRefreshIntervals.push(0);
              }
              let i = this._color.push([255, 255, 255]) - 1;
              const attributes = hass.states[entity.entity].attributes;
              if (attributes['color_mode'] == 'color_temp' && attributes['color_temp']) {
                this._color[i] = this._TemperatureToRGB(parseInt(attributes['color_temp']));
              } else if (attributes['rgb_color']) {
                this._color[i] = attributes['rgb_color'];
              }
              let j = this._brightness.push(-1) - 1;
              if (hass.states[entity.entity].attributes['brightness']) {
                this._brightness[j] = hass.states[entity.entity].attributes['brightness'];
              }
            } else {
              this._log('Entity <' + entity.entity + '> not found');
              this._states.push('');
              this._canvas.push(null);
              this._unit_of_measurement.push('');
              this._text.push('');
              this._spritetext.push('');
              this._rooms.push('');
              this._sprites.push('');
              this._icons.push('');
              this._iconurls.push('');
              this._screens.push('');
              this._screenurls.push('');
              this._screenRefreshTimers.push(null);
              this._screenRefreshIntervals.push(0);
              this._position.push(null);
              this._lights.push('');
              this._color.push([255, 255, 255]);
              this._brightness.push(-1);
            }
          });
          this._firstcall = false;
        }

        if (this._renderer && this._modelready) {
          let torerender = false;
          if (this._config.overlay) {
            if (this._config.overlay == 'yes') {
              if (this._overlay_entity) {
                if (this._overlay_state) {
                  if (this._overlay_state != hass.states[this._overlay_entity].state) {
                    this._setoverlaycontent(this._overlay_entity);
                  }
                }
              }
            }
          }
          this._config.entities.forEach((entity, i) => {
            try {
            if (hass.states[entity.entity]) {
              let state = this._statewithtemplate(entity);
              if (entity.type3d == 'cover') {
                let toupdate = false;
                if (hass.states[entity.entity].attributes['current_position'] !== undefined) {
                  if (this._position[i] != hass.states[entity.entity].attributes['current_position']) {
                    this._position[i] = hass.states[entity.entity].attributes['current_position'];
                    toupdate = true;
                  }
                  if (state !== this._states[i]) {
                    this._states[i] = state;
                    toupdate = true;
                  }
                } else {
                  if (state != this._states[i]) {
                    toupdate = true;
                    this._states[i] = state;
                  }
                }
                if (toupdate) {
                  this._updatecover(entity, state, i);
                  torerender = true;
                }
              }
              if (entity.type3d == 'light') {
                let toupdate = false;
                if (this._states[i] !== state) {
                  this._states[i] = state;
                  toupdate = true;
                }
                if (hass.states[entity.entity].attributes['color_mode']) {
                  const attributes = hass.states[entity.entity].attributes;
                  let newcolor: number[] = null;
                  if (attributes['color_mode'] == 'color_temp' && attributes['color_temp']) {
                    newcolor = this._TemperatureToRGB(parseInt(attributes['color_temp']));
                  } else if (attributes['rgb_color']) {
                    newcolor = attributes['rgb_color'];
                  }
                  if (newcolor && !this._colorsEqual(newcolor, this._color[i])) {
                    toupdate = true;
                    this._color[i] = newcolor;
                  }
                }
                if (hass.states[entity.entity].attributes['brightness']) {
                  if (hass.states[entity.entity].attributes['brightness'] !== this._brightness[i]) {
                    toupdate = true;
                    this._brightness[i] = hass.states[entity.entity].attributes['brightness'];
                  }
                }
                if (toupdate) {
                  this._updatelight(entity, i);
                  torerender = true;
                }
              } else if (entity.type3d == 'text') {
                let toupdate = false;
                if (entity.text.attribute) {
                  if (hass.states[entity.entity].attributes[entity.text.attribute]) {
                    if (this._text[i] != hass.states[entity.entity].attributes[entity.text.attribute]) {
                      this._text[i] = hass.states[entity.entity].attributes[entity.text.attribute];
                      toupdate = true;
                    }
                  } else {
                    this._text[i] = '';
                    toupdate = true;
                  }
                } else {
                  if (this._text[i] != this._statewithtemplate(entity)) {
                    this._text[i] = this._statewithtemplate(entity);
                    toupdate = true;
                  }
                }
                if (this._canvas[i] && toupdate) {
                  this._updatetext(entity, this._text[i], this._canvas[i], this._unit_of_measurement[i]);
                  torerender = true;
                }
              } else if (entity.type3d == 'rotate') {
                this._states[i] = state;
                this._rotatecalc(entity, i);
              } else if (entity.type3d == 'position') {
                this._states[i] = state;
                if (this._updateposition(entity, i)) {
                  torerender = true;
                }
              } else if (entity.type3d == 'icon') {
                this._states[i] = state;
                if (this._updateicon(entity, i)) {
                  torerender = true;
                }
              } else if (entity.type3d == 'screen') {
                this._states[i] = state;
                if (this._updatescreen(entity, i)) {
                  torerender = true;
                }
              } else if (this._states[i] !== state) {
                this._states[i] = state;
                if (entity.type3d == 'color') {
                  this._updatecolor(entity, i);
                  torerender = true;
                } else if (entity.type3d == 'hide') {
                  this._updatehide(entity, i);
                  torerender = true;
                } else if (entity.type3d == 'show') {
                  this._updateshow(entity, i);
                  torerender = true;
                } else if (entity.type3d == 'door') {
                  this._updatedoor(entity, i);
                  torerender = true;
                } else if (entity.type3d == 'room') {
                  let toupdate = false;
                  if (entity.room.attribute) {
                    if (hass.states[entity.entity].attributes[entity.room.attribute]) {
                      if (this._spritetext[i] != hass.states[entity.entity].attributes[entity.room.attribute]) {
                        this._spritetext[i] = hass.states[entity.entity].attributes[entity.room.attribute];
                        toupdate = true;
                      }
                    } else {
                      this._spritetext[i] = '';
                      toupdate = true;
                    }
                  } else {
                    if (entity.room.label_text) {
                      if (entity.room.label_text == 'template') {
                        if (this._spritetext[i] != this._statewithtemplate(entity)) {
                          this._spritetext[i] = this._statewithtemplate(entity);
                          toupdate = true;
                        }
                      } else {
                        if (this._spritetext[i] != this._states[i]) {
                          this._spritetext[i] = this._states[i];
                          toupdate = true;
                        }
                      }
                    }
                  }

                  if (this._canvas[i] && toupdate) {
                    this._updateroom(entity, this._spritetext[i], this._unit_of_measurement[i], i);
                    this._updateroomcolor(entity, i);
                    torerender = true;
                  }
                }
              }
            } else {
              console.warn('hass-3d-floorplan: entity <' + entity.entity + '> not found');
            }
            } catch (entityError) {
              console.error(
                'hass-3d-floorplan: error updating entity <' + entity.entity + '>',
                entityError,
              );
            }
          });
          if (torerender) {
            this._render();
          }
        }
      }
    } catch (e) {
      console.error('hass-3d-floorplan: error in hass update', e);
    }
  }

  private _initSky(): void {
    const effectController = {
      turbidity: 10,
      rayleigh: 3,
      mieCoefficient: 0.005,
      mieDirectionalG: 0.7,
      elevation: 15,
      azimuth: 0,
    };

    
    this._log('Init Sky');




    const showBackground = this._config.sky_background !== 'no';

    this._sky = new Sky();
    this._sky.scale.setScalar(100000);
    if (showBackground) {
      this._scene.add(this._sky);
    }

    const uniforms = this._sky.material.uniforms;
    uniforms['turbidity'].value = effectController.turbidity;
    uniforms['rayleigh'].value = effectController.rayleigh;
    uniforms['mieCoefficient'].value = effectController.mieCoefficient;
    uniforms['mieDirectionalG'].value = effectController.mieDirectionalG;



    this._log('Init Ground');

    const groundGeo = new THREE.PlaneGeometry(10000, 10000);
    const groundMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    groundMat.color.setHSL(0.095, 1, 0.75);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -5;
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = false;
    ground.castShadow = false;


    if (showBackground) {
      this._scene.add(ground);
    }

    

    this._log('Init Sun');

    this._sun = new THREE.DirectionalLight(0xffffff, 2.0);
    const sun = new THREE.Vector3();
    this._scene.add(this._sun);

    const sunState = this._hass.states['sun.sun'];
    if (sunState) {
      if (sunState.attributes['azimuth']) {
        effectController.azimuth = Number(sunState.attributes['azimuth']);
      }
      if (sunState.attributes['elevation']) {
        effectController.elevation = Number(sunState.attributes['elevation']);
      }
    } else {
      console.warn("hass-3d-floorplan: sky enabled but 'sun.sun' entity not found; using default sun position");
    }

    let south: THREE.Vector3;

    south = new THREE.Vector3();

    if (this._config.north) {
      south.x = -this._config.north.x;
      south.z = -this._config.north.z;
      south.y = 0;
    } else {
      south.x = 0;
      south.z = 1;
      south.y = 0;
    }

    let south_sphere: THREE.Spherical;

    south_sphere = new THREE.Spherical();

    south_sphere.setFromVector3(south);

    south_sphere.phi = THREE.MathUtils.degToRad(90 - effectController.elevation);

    south_sphere.theta = THREE.MathUtils.degToRad(
      THREE.MathUtils.radToDeg(south_sphere.theta) - effectController.azimuth,
    );

    sun.setFromSphericalCoords(1, south_sphere.phi, south_sphere.theta);

    if (sun.y < 0) {
      this._sun.intensity = 0;
    }

    uniforms['sunPosition'].value.copy(sun);

    this._sun.position.copy(sun.multiplyScalar(5000));

    
    const d = 1000;

    this._sun.castShadow = true;

    this._sun.shadow.mapSize.width = 1024;
    this._sun.shadow.mapSize.height = 1024;
    this._sun.shadow.camera.near = 4000;
    this._sun.shadow.camera.far = 6000;

    this._sun.shadow.camera.left = -d;
    this._sun.shadow.camera.right = d;
    this._sun.shadow.camera.top = d;
    this._sun.shadow.camera.bottom = -d;

    this._renderer.shadowMap.needsUpdate = true;

    
  }

  private _initTorch(): void {
    this._torch = new THREE.DirectionalLight(0xffffff, 0.2);
    this._torchTarget = new THREE.Object3D();
    this._torchTarget.name = 'Torch Target';
    this._torch.target = this._torchTarget;
    this._torch.matrixAutoUpdate = true;
    this._scene.add(this._torch);
    this._scene.add(this._torchTarget);

    this._torch.castShadow = false;

    this._torch.position.copy(this._camera.position);
    this._torch.rotation.copy(this._camera.rotation);
    this._camera.getWorldDirection(this._torch.target.position);

    if (this._hass.states[this._config.globalLightPower]) {
      if (!Number.isNaN(this._hass.states[this._config.globalLightPower].state)) {
        this._torch.intensity = Number(this._hass.states[this._config.globalLightPower].state);
      }
    } else {
      if (this._config.globalLightPower) {
        this._torch.intensity = Number(this._config.globalLightPower);
      }
    }
  }

  private _initAmbient(): void {
    let intensity = 0.5;

    if (this._hass.states[this._config.globalLightPower]) {
      if (!Number.isNaN(this._hass.states[this._config.globalLightPower].state)) {
        intensity = Number(this._hass.states[this._config.globalLightPower].state);
      }
    } else {
      if (this._config.globalLightPower) {
        intensity = Number(this._config.globalLightPower);
      }
    }

    if (this._config.sky == 'yes') {
      this._ambient_light = new THREE.HemisphereLight(0xffffff, 0x000000, 0.2);
      this._ambient_light.groundColor.setHSL(0.095, 1, 0.75);
      this._ambient_light.intensity = intensity;
    } else {
      this._ambient_light = new THREE.AmbientLight(0xffffff, 0.2);
      this._ambient_light.intensity = intensity;
    }

    this._scene.add(this._ambient_light);
  }

  protected display3dmodel(): void {
    

    this._log('Start Build Renderer');
    this._modelready = false;

    

    this._scene = new THREE.Scene();

    this._camera = new THREE.PerspectiveCamera(45, 1, 0.1, 10000);

    

    this._renderer = new THREE.WebGLRenderer({
      antialias: true,
      logarithmicDepthBuffer: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this._maxtextureimage = this._renderer.capabilities.maxTextures;
    this._log('Max Texture Image Units: ' + this._maxtextureimage);
    this._log('Max Texture Image Units: number of lights casting shadow should be less than the above number');

    this._availableshadows = Math.max(6, this._maxtextureimage - 4);

    this._renderer.domElement.addEventListener('webglcontextlost', (evt: Event) => {
      evt.preventDefault();
      if (!this._tearingDown) {
        console.warn('hass-3d-floorplan: WebGL context lost; waiting for restore');
      }
    });
    this._renderer.domElement.addEventListener('webglcontextrestored', () => {
      this._log('hass-3d-floorplan: WebGL context restored; re-rendering');
      if (this._modelready && this._renderer) {
        this._renderer.shadowMap.needsUpdate = true;
        this._render();
      }
    });

    this._renderer.domElement.style.width = '100%';
    this._renderer.domElement.style.height = '100%';
    this._renderer.domElement.style.display = 'block';

    if (this._config.backgroundColor) {
      if (this._config.backgroundColor == 'transparent') {
        this._renderer.setClearColor(0x000000, 0);
      } else {
        this._scene.background = new THREE.Color(this._config.backgroundColor);
      }
    } else {
      this._scene.background = new THREE.Color('#aaaaaa');
    }

    
    if (this._config.sky && this._config.sky == 'yes') {
      this._renderer.outputEncoding = THREE.sRGBEncoding;
    }
    this._renderer.toneMapping = THREE.LinearToneMapping;
    
    this._renderer.toneMappingExposure = 0.6;
    this._renderer.localClippingEnabled = true;
    this._renderer.physicallyCorrectLights = false;

    if (this._config.path && this._config.path != '') {
      let path = this._config.path;
      const lastChar = path.charAt(path.length - 1);
      if (lastChar == '.') {
        path = '';
      } else if (lastChar != '/') {
        path = path + '/';
      }
      this._log('Path: ' + path);

      let fileExt = this._config.objfile.split('?')[0].split('.').pop();

      if (fileExt == 'obj') {

        if (this._config.mtlfile && this._config.mtlfile != '') {
          const mtlLoader: MTLLoader = new MTLLoader();
          mtlLoader.setPath(path);
          mtlLoader.load(
            this._config.mtlfile,
            this._onLoaded3DMaterials.bind(this),
            this._onLoadMaterialProgress.bind(this),
            this._onLoadError.bind(this),
          );
        } else {
          const objLoader: OBJLoader = new OBJLoader();
          objLoader.load(
            path + this._config.objfile,
            this._onLoaded3DModel.bind(this),
            this._onLoadObjectProgress.bind(this),
            this._onLoadError.bind(this),
          );
        }
        this._modeltype = ModelSource.OBJ;
      } else if (fileExt == 'glb') {
        
        const loader = new GLTFLoader().setPath(path);

        if (!this._dracoLoader) {
          this._dracoLoader = new DRACOLoader();
        }
        this._dracoLoader.setDecoderPath(
          this._config.draco_decoder_path
            ? this._config.draco_decoder_path
            : _defaultDracoDecoderPath(),
        );
        loader.setDRACOLoader(this._dracoLoader);
        loader.setMeshoptDecoder(MeshoptDecoder);

        this._modeltype = ModelSource.GLB;
        this._loadGLBModel(loader, path);
      }
    } else {
      throw new Error('Path is empty');
    }
    this._log('End Build Renderer');
  }

  private _onLoadError(event: any): void {


    let message: string;
    if (event instanceof Error) {
      message = event.message;
    } else if (event && (event as ErrorEvent).error) {
      const err = (event as ErrorEvent).error;
      message = err instanceof Error ? err.message : String(err);
    } else if (event && typeof (event as any).message === 'string') {
      message = (event as any).message;
    } else if (typeof event === 'string') {
      message = event;
    } else {
      message = 'Model failed to load (no further detail provided by the loader)';
    }
    const file = this._config && this._config.objfile ? this._config.objfile : 'model';
    const fullMessage = `Failed to load ${file}: ${message}`;
    console.error('hass-3d-floorplan: ' + fullMessage, event);
    if (this._content) {
      this._content.innerText = fullMessage;
    }
    try {
      render(this._showError(fullMessage), this._card);
    } catch (_e) {

    }
  }

  private async _loadGLBModel(loader: GLTFLoader, path: string): Promise<void> {
    try {
      const url = path + this._config.objfile;
      const buffer = await this._fetchModelBuffer(url);

      if (this._content) {
        this._content.innerText = localize('common.loading') + ': 100%';
      }

      loader.parse(buffer, path, this._onLoadedGLTF3DModel.bind(this), (error: ErrorEvent): void => {
        console.error('hass-3d-floorplan: failed to parse model', error);
        if (this._content) {
          this._content.innerText = localize('common.error_parsing');
        }
      });
    } catch (error) {
      console.error('hass-3d-floorplan: failed to load model', error);
      if (this._content) {
        this._content.innerText = localize('common.error_loading');
      }
    }
  }

  private async _fetchModelBuffer(url: string): Promise<ArrayBuffer> {
    
    
    
    const cacheEnabled = this._config.model_cache != 'no' && typeof caches !== 'undefined';

    if (cacheEnabled) {
      try {
        const cache = await caches.open('hass-3d-floorplan-models');
        const cached = await cache.match(url);

        if (cached) {
          this._log('hass-3d-floorplan: model loaded from local cache');
          this._revalidateModelCache(cache, url, cached);
          return await cached.arrayBuffer();
        }

        const fetched = await this._fetchWithProgress(url);
        try {
          await cache.put(url, new Response(fetched.buffer, { headers: fetched.headers }));
        } catch (cacheError) {
          console.warn('hass-3d-floorplan: unable to cache model', cacheError);
        }
        return fetched.buffer;
      } catch (cacheError) {
        console.warn('hass-3d-floorplan: model cache unavailable', cacheError);
      }
    }

    return (await this._fetchWithProgress(url)).buffer;
  }

  private async _fetchWithProgress(url: string): Promise<{ buffer: ArrayBuffer; headers: Headers }> {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error('HTTP ' + response.status + ' while fetching ' + url);
    }

    const headers = new Headers();
    ['content-type', 'last-modified', 'etag'].forEach((name) => {
      const value = response.headers.get(name);
      if (value) {
        headers.set(name, value);
      }
    });

    if (!response.body) {
      return { buffer: await response.arrayBuffer(), headers };
    }

    const total = Number(response.headers.get('content-length')) || 0;
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      chunks.push(value);
      received += value.length;
      if (this._content) {
        const loading = localize('common.loading');
        this._content.innerText = total
          ? loading + ': ' + Math.round((received / total) * 100) + '%'
          : loading + ': ' + (received / (1024 * 1024)).toFixed(1) + ' MB';
      }
    }

    const buffer = new Uint8Array(received);
    let offset = 0;
    chunks.forEach((chunk) => {
      buffer.set(chunk, offset);
      offset += chunk.length;
    });

    return { buffer: buffer.buffer, headers };
  }

  private async _revalidateModelCache(cache: Cache, url: string, cached: Response): Promise<void> {
    try {
      const etag = cached.headers.get('etag');
      const lastModified = cached.headers.get('last-modified');

      
      
      
      if (!etag && !lastModified) {
        return;
      }

      const headers: Record<string, string> = {};
      if (etag) {
        headers['If-None-Match'] = etag;
      }
      if (lastModified) {
        headers['If-Modified-Since'] = lastModified;
      }

      const response = await fetch(url, { headers, cache: 'no-cache' });

      if (response.ok && response.status != 304) {
        await cache.put(url, response);
        this._log(
          'hass-3d-floorplan: model file changed on the server; the new version will show on the next dashboard load',
        );
      }
    } catch (error) {
      
    }
  }

  private _onLoadMaterialProgress(_progress: ProgressEvent): void {
    
    this._content.innerText =
      localize('common.loading') + ' 1/2: ' + Math.round((_progress.loaded / _progress.total) * 100) + '%';
  }

  private _onLoadObjectProgress(_progress: ProgressEvent): void {
    
    this._content.innerText =
      localize('common.loading') + ' 2/2: ' + Math.round((_progress.loaded / _progress.total) * 100) + '%';
  }

  private _onLoadedGLTF3DModel(gltf: GLTF) {
    this._onLoaded3DModel(gltf.scene);
  }

  private _onLoaded3DModel(object: Object3D): void {
    

    this._log('Object loaded start');

    this._initobjects(object);

    this._bboxmodel = new THREE.Object3D();

    this._levels.forEach((element) => {
      this._bboxmodel.add(element);
    });

    this._scene.add(this._bboxmodel);

    this._bboxmodel.updateMatrixWorld(true);

    this._content.innerText = localize('common.finishing') + '…';

    if (this._config.show_axes) {
      if (this._config.show_axes == 'yes') {
        this._scene.add(new THREE.AxesHelper(300));
      }
    }

    if (this._config.shadow && this._config.shadow == 'yes') {
      this._log('Shadow On');
      this._renderer.shadowMap.enabled = true;
      this._renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this._renderer.shadowMap.autoUpdate = false;
    } else {
      this._log('Shadow Off');
      this._renderer.shadowMap.enabled = false;
    }

    this._add3dObjects();

    this._log('Object loaded end');

    if (this._content && this._renderer) {
      this._modelready = true;
      this._log('Show canvas');
      this._levelbar = document.createElement('div');
      this._zoombar = document.createElement('div');
      this._selectionbar = document.createElement('div');
      this._content.innerText = '';
      this._content.appendChild(this._levelbar);
      this._content.appendChild(this._zoombar);
      this._content.appendChild(this._selectionbar);
      this._content.appendChild(this._renderer.domElement);
      this._selectedlevel = -1;

      render(this._getSelectionBar(), this._selectionbar);

      this._content.addEventListener('mousedown', this._mousedownEventListener);
      this._content.addEventListener('mousemove', this._mousemoveEventListener);
      this._content.addEventListener('mouseup', this._mouseupEventListener);
      this._content.addEventListener('dblclick', this._performActionListener);
      this._content.addEventListener('touchstart', this._performActionListener);
      this._content.addEventListener('keydown', this._performActionListener);

      this._setCamera();

      this._controls = new OrbitControls(this._camera, this._renderer.domElement);

      
      
      let maxPixelRatio = Number(this._config.max_pixel_ratio);
      if (!Number.isFinite(maxPixelRatio) || maxPixelRatio <= 0) {
        maxPixelRatio = 2;
      }
      this._renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxPixelRatio));

      this._controls.maxPolarAngle = (0.85 * Math.PI) / 2;
      this._controls.addEventListener('change', this._changeListener);

      this._setLookAt();

      this._controls.update();

      if (this._config.lock_camera == 'yes') {
        
        this._controls.enabled = false;
      }

      if (this._config.sky && this._config.sky == 'yes') {
        this._initSky();
      }

      if (!this._config.sky || this._config.sky == 'no') {
        this._initTorch();
      }

      this._initAmbient();

      this._getOverlay();

      this._manageZoom();

      const initialLevel = typeof this._config.initialLevel === 'undefined' ? -1 : this._config.initialLevel;
      this._setVisibleLevel(initialLevel);

      this._resizeCanvas();

      

      this._startVisibilityWatch();

      if (this._ispanel() || this._issidebar()) {
        this._resizeObserver.observe(this._card);
      }
    }
  }

  private _initobjects(object: THREE.Object3D) {
    this._log('Ãnit Objects, Levels and Raycasting');

    let level = 0;
    this._levels = [];
    this._raycasting = [];
    this._raycastinglevels = [];
    

    this._log('Found level 0');

    this._levels[0] = new THREE.Object3D();
    this._raycastinglevels[0] = [];

    const regex = /lvl(?<level>\d{3})/;

    let imported_objects: THREE.Object3D[] = [];





    object.updateMatrixWorld(true);

    object.traverse((element) => {
      imported_objects.push(element);
    });

    imported_objects.forEach((element) => {
      let found;

      found = element.name.match(regex);

      if (found) {
        if (!this._levels[Number(found.groups?.level)]) {
          this._log('Found level ' + found.groups?.level);
          this._levels[Number(found.groups?.level)] = new THREE.Object3D();
          this._raycastinglevels[Number(found.groups?.level)] = [];
        }

        element.userData = { level: Number(found.groups?.level) };
        element.name = element.name.slice(6);


        this._levels[Number(found.groups?.level)].attach(element);
        level = Number(found.groups?.level);
      } else {
        element.userData = { level: 0 };
        this._levels[0].attach(element);
        level = 0;
      }

      element.receiveShadow = true;

      if (element.name.includes('transparent_slab')) {
        element.castShadow = true;
        if ((element as THREE.Mesh).material instanceof THREE.MeshPhongMaterial) {
          ((element as THREE.Mesh).material as THREE.MeshPhongMaterial).depthWrite = false;
        } else if ((element as THREE.Mesh).material instanceof THREE.MeshBasicMaterial) {
          ((element as THREE.Mesh).material as THREE.MeshBasicMaterial).depthWrite = false;
        } else if ((element as THREE.Mesh).material instanceof THREE.MeshStandardMaterial) {
          ((element as THREE.Mesh).material as THREE.MeshStandardMaterial).transparent = true;
          ((element as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0;
          ((element as THREE.Mesh).material as THREE.MeshStandardMaterial).depthWrite = false;
        }
        return;
      }

      if (this._modeltype == ModelSource.GLB) {
        if (element.name.includes('_hole_')) {
          element.castShadow = false;
          if ((element as THREE.Mesh).material instanceof THREE.MeshStandardMaterial) {
            ((element as THREE.Mesh).material as THREE.MeshStandardMaterial).transparent = true;
            ((element as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0;
          }
          return;
        }
      }

      this._raycastinglevels[level].push(element);
      

      if (element instanceof THREE.Mesh) {
        if (!Array.isArray((element as THREE.Mesh).material)) {
          if (((element as THREE.Mesh).material as THREE.Material).opacity != 1) {
            if ((element as THREE.Mesh).material instanceof THREE.MeshPhongMaterial) {
              ((element as THREE.Mesh).material as THREE.MeshPhongMaterial).depthWrite = false;
            } else if ((element as THREE.Mesh).material instanceof THREE.MeshBasicMaterial) {
              ((element as THREE.Mesh).material as THREE.MeshBasicMaterial).depthWrite = false;
            } else if ((element as THREE.Mesh).material instanceof THREE.MeshStandardMaterial) {
              ((element as THREE.Mesh).material as THREE.MeshBasicMaterial).depthWrite = false;
            }
            element.castShadow = false;
            return;
          }
        }
      }

      const shadow = this._config.shadow ? this._config.shadow : 'no';

      if (shadow == 'no') {
        element.castShadow = false;
      } else {
        element.castShadow = true;
      }

      return;
    });

    this._displaylevels = [];
    this._levels.forEach((level, index) => {
      if (level) {
        this._displaylevels.push(true);
        this._raycasting = this._raycasting.concat(this._raycastinglevels[index]);
      }
    });
    this._log('End Init Objects. Number of levels found: ' + this._levels.length);
  }

  private _setVisibleLevel(level: number) {
    const cumulative = this._config.levelSelectionMode === 'cumulative';
    this._levels.forEach((element, i) => {
      if (level == -1) {
        this._displaylevels[i] = true;
      } else if (cumulative) {

        this._displaylevels[i] = i <= level;
      } else {
        this._displaylevels[i] = i == level;
      }
      element.visible = this._displaylevels[i];
    });
    this._updateRaycasting();
    render(this._getLevelBar(), this._levelbar);
  }

  private _toggleVisibleLevel(level: number): void {
    const cumulative = this._config.levelSelectionMode === 'cumulative';
    this._levels.forEach((element, i) => {
      if (level == -1) {
        this._displaylevels[i] = true;
      } else if (cumulative) {


        this._displaylevels[i] = i <= level;
      } else if (level == i) {
        this._displaylevels[i] = !this._displaylevels[i];
      }
      element.visible = this._displaylevels[i];
    });
    this._updateRaycasting();
  }

  private _updateRaycasting() {
    this._raycasting = [];
    this._displaylevels.forEach((visible, index) => {
      if (visible) {
        this._raycasting = this._raycasting.concat(this._raycastinglevels[index]);
      }
    });
  }

  private _getZoomBar(): TemplateResult {
    if (this._levels) {
      if (this._zoom.length > 0) {
        return html`
          <div class="category" style="opacity: 0.5; position: absolute; bottom: 0px; left: 0px">
            ${this._getZoomButtons()}
          </div>
        `;
      } else {
        return html``;
      }
    } else {
      return html``;
    }
  }

  private _getZoomButtons(): TemplateResult[] {
    const iconArray: TemplateResult[] = [];

    iconArray.push(html`
      <div class="row" style="background-color:black;">
        <font color="white">
          <h3d-button style="opacity: 100%;" label="reset" .index=${-1} @click=${this._handleZoomClick.bind(this)}>
          </h3d-button>
        </font>
      </div>
    `);

    this._zoom.forEach((element, index) => {
      if (element) {
        iconArray.push(html`
          <div class="row" style="background-color:black;">
            <font color="white">
              <h3d-button label=${element.name} .index=${index} @click=${this._handleZoomClick.bind(this)}>
              </h3d-button>
            </font>
          </div>
        `);
      }
    });

    return iconArray;
  }

  private _getLevelBar(): TemplateResult {
    if (this._levels) {
      if (this._levels.length > 1 && (this._config.hideLevelsMenu == null || this._config.hideLevelsMenu == 'no')) {
        return html` <div class="category" style="opacity: 0.5; position: absolute">${this._getLevelIcons()}</div> `;
      } else {
        return html``;
      }
    } else {
      return html``;
    }
  }

  private _getLevelIcons(): TemplateResult[] {
    const iconArray: TemplateResult[] = [];

    iconArray.push(html`
      <div class="row" style="background-color:black;">
        <font color="white">
          <ha-icon
            .icon=${`mdi:format-list-numbered`}
            style="opacity: 100%;"
            class="ha-icon-large"
            .index=${-1}
            @click=${this._handleLevelClick.bind(this)}
          >
          </ha-icon>
        </font>
      </div>
    `);

    this._levels.forEach((element, index) => {
      if (element) {
        const opacity = this._displaylevels[index] ? '100%' : '60%';
        if (index <= 9) {
          iconArray.push(html`
            <div class="row" style="background-color:black;">
              <font color="white">
                <ha-icon
                  .icon=${`mdi:numeric-${index}-box-multiple`}
                  style=${`opacity: ${opacity};`}
                  class="ha-icon-large"
                  .index=${index}
                  @click=${this._handleLevelClick.bind(this)}
                >
                </ha-icon>
              </font>
            </div>
          `);
        } else {


          iconArray.push(html`
            <div class="row" style="background-color:black;">
              <font color="white">
                <div
                  style=${`opacity: ${opacity}; width: 40px; height: 40px; line-height: 40px; text-align: center; border: 2px solid white; border-radius: 4px; font-size: 18px; font-weight: bold; cursor: pointer; box-sizing: border-box;`}
                  .index=${index}
                  @click=${this._handleLevelClick.bind(this)}
                >
                  ${index}
                </div>
              </font>
            </div>
          `);
        }
      }
    });

    return iconArray;
  }

  private _getSelectionBar(): TemplateResult {
    if (this._config.selectionMode == 'yes') {
      const buttonArray: TemplateResult[] = [];
      buttonArray.push(html`
        <div class="row" style="background-color:black;">
          <font color="white">
            <h3d-button
              style="opacity: 100%;"
              label="clear selections (${this._selectedobjects.length})"
              @click=${this._handleClearSelectionsClick.bind(this)}
            >
            </h3d-button>
          </font>
        </div>
      `);

      buttonArray.push(html`
        <div class="row" style="background-color:black;">
          <font color="white">
            <h3d-button
              style="opacity: 100%;"
              label="${this._selectionModeEnabled ? 'Disable Selection' : 'Enable Selection'}"
              @click=${this._handleToggleSelectionMode.bind(this)}
            >
            </h3d-button>
          </font>
        </div>
      `);

      return html`
        <div class="category" style="opacity: 0.5; position: absolute; bottom: 0px; right: 0px">${buttonArray}</div>
      `;
    } else {
      return html``;
    }
  }

  private _setSelectionMaterials(show: boolean): void {
    this._selectedobjects.forEach((objectName) => {
      let object: any = this._scene.getObjectByName(objectName);
      if (object) {
        object.material = show ? this._selectedmaterial : this._initialobjectmaterials[objectName];
      }
    });
    this._render();
  }

  private _handleClearSelectionsClick(ev): void {
    ev.stopPropagation();
    this._setSelectionMaterials(false);
    this._selectedobjects = [];
    this._log('Cleared selected objects');
    render(this._getSelectionBar(), this._selectionbar);
  }

  private _handleToggleSelectionMode(ev): void {
    ev.stopPropagation();
    this._selectionModeEnabled = !this._selectionModeEnabled;
    this._setSelectionMaterials(this._selectionModeEnabled);
    render(this._getSelectionBar(), this._selectionbar);
  }

  private _handleZoomClick(ev): void {
    ev.stopPropagation();

    if (ev.target.index == -1) {
      this._setCamera();

      this._setLookAt();

      this._controls.update();

      this._render();

      return;
    }

    const zoom = this._zoom[ev.target.index];

    if (zoom.level != null) {
      this._setVisibleLevel(zoom.level);
    }

    this._camera.position.set(
      this._zoom[ev.target.index].position.x,
      this._zoom[ev.target.index].position.y,
      this._zoom[ev.target.index].position.z,
    );

    this._camera.rotation.set(
      this._zoom[ev.target.index].rotation.x,
      this._zoom[ev.target.index].rotation.y,
      this._zoom[ev.target.index].rotation.z,
    );

    this._controls.target.set(
      this._zoom[ev.target.index].target.x,
      this._zoom[ev.target.index].target.y,
      this._zoom[ev.target.index].target.z,
    );

    this._camera.updateProjectionMatrix();

    this._controls.update();

    this._render();
  }

  private _handleLevelClick(ev): void {
    ev.stopPropagation();

    this._toggleVisibleLevel(ev.target.index);

    render(this._getLevelBar(), this._levelbar);

    this._render();
  }

  private _getOverlay(): void {
    if (this._config.overlay == 'yes') {
      this._log('Start config Overlay');
      const overlay = document.createElement('div');
      overlay.id = 'overlay';
      overlay.className = 'overlay';
      overlay.style.setProperty('position', 'absolute');
      if (this._config.overlay_alignment) {
        switch (this._config.overlay_alignment) {
          case 'top-left':
            overlay.style.setProperty('top', '0px');
            overlay.style.setProperty('left', '0px');
            break;
          case 'top-right':
            overlay.style.setProperty('top', '0px');
            overlay.style.setProperty('right', '0px');
            break;
          case 'bottom-left':
            overlay.style.setProperty('bottom', '0px');
            overlay.style.setProperty('left', '0px');
            break;
          case 'bottom-right':
            overlay.style.setProperty('bottom', '0px');
            overlay.style.setProperty('right', '0px');
            break;
          default:
            overlay.style.setProperty('top', '0px');
            overlay.style.setProperty('left', '0px');
        }
      }
      if (this._config.overlay_width) {
        overlay.style.setProperty('width', this._config.overlay_width + '%');
      } else {
        overlay.style.setProperty('width', '33%');
      }
      if (this._config.overlay_height) {
        overlay.style.setProperty('height', this._config.overlay_height + '%');
      } else {
        overlay.style.setProperty('height', '20%');
      }

      if (this._config.overlay_bgcolor) {
        overlay.style.setProperty('background-color', this._config.overlay_bgcolor);
      } else {
        overlay.style.setProperty('background-color', 'transparent');
      }
      if (this._config.overlay_fgcolor) {
        overlay.style.setProperty('color', this._config.overlay_fgcolor);
      } else {
        overlay.style.setProperty('color', 'black');
      }
      if (this._config.overlay_font) {
        overlay.style.fontFamily = this._config.overlay_font;
      }
      if (this._config.overlay_fontsize) {
        overlay.style.fontSize = this._config.overlay_fontsize;
      }

      overlay.style.setProperty('overflow', 'hidden');
      overlay.style.setProperty('white-space', 'nowrap');
      let zindex = '';

      try {
        zindex = this._getZIndex(this._renderer.domElement.parentNode);
      } catch (error) {
        console.warn('hass-3d-floorplan: could not compute overlay z-index', error);
      }

      if (zindex) {
        overlay.style.setProperty('z-index', (Number(zindex) + 1).toString(10));
      } else {
        overlay.style.setProperty('z-index', '999');
      }

      (this._renderer.domElement.parentNode as HTMLElement).style.setProperty('position', 'relative');
      this._renderer.domElement.parentNode.appendChild(overlay);
      this._overlay = overlay;
      this._log('End config Overlay');
    }
  }

  private _setCamera(): void {
    const box: THREE.Box3 = new THREE.Box3().setFromObject(this._bboxmodel);

    this._modelX = this._bboxmodel.position.x = -(box.max.x - box.min.x) / 2;
    this._modelY = this._bboxmodel.position.y = -box.min.y;
    this._modelZ = this._bboxmodel.position.z = -(box.max.z - box.min.z) / 2;

    if (this._config.camera_position) {
      this._camera.position.set(
        this._config.camera_position.x,
        this._config.camera_position.y,
        this._config.camera_position.z,
      );
    } else {
      this._camera.position.set(box.max.x * 1.3, box.max.y * 5, box.max.z * 1.3);
    }

    if (this._config.camera_rotate) {
      this._camera.rotation.set(
        this._config.camera_rotate.x,
        this._config.camera_rotate.y,
        this._config.camera_rotate.z,
      );
    } else {
      this._camera.rotation.set(0, 0, 0);
    }

    this._camera.updateProjectionMatrix();
  }

  private _setLookAt(): void {
    const box: THREE.Box3 = new THREE.Box3().setFromObject(this._bboxmodel);

    if (this._config.camera_target) {
      this._controls.target.set(
        this._config.camera_target.x,
        this._config.camera_target.y,
        this._config.camera_target.z,
      );
    } else {
      this._camera.lookAt(box.max.multiplyScalar(0.5));
    }
    this._camera.updateProjectionMatrix();
  }

  private _setNoShadowLight(object: THREE.Object3D): void {
    object.receiveShadow = true;
    object.castShadow = false;

    return;
  }

  private _onLoaded3DMaterials(materials: MTLLoader.MaterialCreator): void {
    
    this._log('Material loaded start');
    materials.preload();
    let path = this._config.path;
    const lastChar = path.substr(-1);
    if (lastChar != '/') {
      path = path + '/';
    }
    const objLoader: OBJLoader = new OBJLoader();
    objLoader.setMaterials(materials);
    objLoader.load(
      path + this._config.objfile,
      this._onLoaded3DModel.bind(this),
      this._onLoadObjectProgress.bind(this),
      this._onLoadError.bind(this),
    );
    this._log('Material loaded end');
  }

  private _add3dObjects(): void {
    try {
      
      this._log('Add Objects Start');
      if (this._states && this._config.entities) {
        this._round_per_seconds = [];
        this._axis_to_rotate = [];
        this._rotation_state = [];
        this._rotation_current_speed = [];
        this._rotation_ramp = [];
        this._rotation_index = [];
        this._animated_transitions = [];
        this._pivot = [];
        this._axis_for_door = [];
        this._degrees = [];
        this._slidingdoor = [];
        this._objposition = [];
        this._slidingdoorposition = [];
        this._curtainpanes = [];
        this._positionoriginals = [];
        this._positionvalues = [];
        this._to_animate = false;
        this._zoom = [];
        this._shadowLightCount = 0;

        this._config.entities.forEach((entity, i) => {
          try {
            this._objposition.push([0, 0, 0]);
            this._pivot.push(null);
            this._axis_for_door.push(null);
            this._degrees.push(0);
            this._slidingdoor.push(null);
            this._slidingdoorposition.push([]);
            this._curtainpanes.push(null);
            this._positionoriginals.push(null);
            this._positionvalues.push(null);
            if (this._hass.states[entity.entity]) {
              if (entity.type3d == 'rotate') {
                this._round_per_seconds.push(entity.rotate.round_per_second);
                this._axis_to_rotate.push(entity.rotate.axis);
                this._rotation_state.push(0);
                this._rotation_current_speed.push(0);
                
                this._rotation_ramp.push(entity.rotate.ramp !== undefined ? Number(entity.rotate.ramp) : 1.5);
                this._rotation_index.push(i);
                let bbox: THREE.Box3;
                let hinge: any;
                if (entity.rotate.hinge) {
                  hinge = this._scene.getObjectByName(entity.rotate.hinge);
                } else {
                  hinge = this._scene.getObjectByName(this._object_ids[i].objects[0].object_id);
                }
                bbox = new THREE.Box3().setFromObject(hinge);
                this._pivot[i] = new THREE.Vector3();
                this._pivot[i].subVectors(bbox.max, bbox.min).multiplyScalar(0.5);
                this._pivot[i].add(bbox.min);

                this._object_ids[i].objects.forEach((element) => {
                  let _obj: any = this._scene.getObjectByName(element.object_id);
                  this._centerobjecttopivot(_obj, this._pivot[i]);
                  _obj.geometry.applyMatrix4(
                    new THREE.Matrix4().makeTranslation(-this._pivot[i].x, -this._pivot[i].y, -this._pivot[i].z),
                  );
                });
              }
              if (entity.type3d == 'door') {
                if (entity.door.doortype != 'swing' && entity.door.doortype != 'slide') {
                  throw new Error('Invalid door type: ' + entity.door.doortype + '. Valid types are: swing, slide');
                }

                if (entity.door.doortype == 'swing') {
                  
                  let position = new THREE.Vector3();
                  if (entity.door.hinge) {
                    let hinge: THREE.Mesh = this._scene.getObjectByName(entity.door.hinge) as THREE.Mesh;
                    hinge.geometry.computeBoundingBox();
                    let boundingBox = hinge.geometry.boundingBox;
                    position.subVectors(boundingBox.max, boundingBox.min);
                    switch (Math.max(position.x, position.y, position.z)) {
                      case position.x:
                        this._axis_for_door[i] = new THREE.Vector3(1, 0, 0);
                        break;
                      case position.z:
                        this._axis_for_door[i] = new THREE.Vector3(0, 0, 1);
                        break;
                      case position.y:
                      default:
                        this._axis_for_door[i] = new THREE.Vector3(0, 1, 0);
                    }
                    position.multiplyScalar(0.5);
                    position.add(boundingBox.min);
                    position.applyMatrix4(hinge.matrixWorld);
                  } else {
                    let pane: THREE.Mesh;

                    if (entity.door.pane) {
                      pane = this._scene.getObjectByName(entity.door.pane) as THREE.Mesh;
                    } else {
                      pane = this._scene.getObjectByName(this._object_ids[i].objects[0].object_id) as THREE.Mesh;
                    }

                    pane.geometry.computeBoundingBox();
                    let boundingBox = pane.geometry.boundingBox;
                    position.subVectors(boundingBox.max, boundingBox.min);
                    const side = entity.door.swing_side || entity.door.side;

                    if (side) {
                      switch (side) {
                        case 'up':
                          position.x = position.x / 2;
                          position.z = position.z / 2;
                          position.y = position.y;
                          if (position.x > position.z) {
                            this._axis_for_door[i] = new THREE.Vector3(1, 0, 0);
                          } else {
                            this._axis_for_door[i] = new THREE.Vector3(0, 0, 1);
                          }
                          break;
                        case 'down':
                          position.x = position.x / 2;
                          position.z = position.z / 2;
                          position.y = 0;
                          if (position.x > position.z) {
                            this._axis_for_door[i] = new THREE.Vector3(1, 0, 0);
                          } else {
                            this._axis_for_door[i] = new THREE.Vector3(0, 0, 1);
                          }
                          break;
                        case 'left':
                          if (position.x > position.z) {
                            position.x = 0;
                            position.z = position.z / 2;
                          } else {
                            position.z = 0;
                            position.x = position.x / 2;
                          }
                          this._axis_for_door[i] = new THREE.Vector3(0, 1, 0);
                          position.y = 0;
                          break;
                        case 'right':
                          if (position.x > position.z) {
                            position.z = position.z / 2;
                          } else {
                            position.x = position.x / 2;
                          }
                          this._axis_for_door[i] = new THREE.Vector3(0, 1, 0);
                          position.y = 0;
                          break;
                        default:
                          throw new Error('Invalid side: ' + side + '. Valid sides are: up, down, left, right');
                      }
                    }
                    position.add(boundingBox.min);
                    position.applyMatrix4(pane.matrixWorld);
                  }

                  this._pivot[i] = position;
                  if (typeof entity.door.swing_degrees !== 'undefined') {
                    this._degrees[i] = entity.door.swing_degrees;
                  } else if (typeof entity.door.degrees !== 'undefined') {
                    this._degrees[i] = entity.door.degrees;
                  } else {
                    this._degrees[i] = 90;
                  }

                  this._object_ids[i].objects.forEach((element) => {
                    let _obj: any = this._scene.getObjectByName(element.object_id);

                    this._centerobjecttopivot(_obj, this._pivot[i]);

                    _obj.geometry.applyMatrix4(
                      new THREE.Matrix4().makeTranslation(-this._pivot[i].x, -this._pivot[i].y, -this._pivot[i].z),
                    );
                  });

                  
                }
                if (entity.door.doortype == 'slide') {
                  
                  

                  this._object_ids[i].objects.forEach((element) => {
                    let _obj: any = this._scene.getObjectByName(element.object_id);
                    let objbbox = new THREE.Box3().setFromObject(_obj);
                    this._slidingdoorposition[i].push(objbbox.min);
                    this._centerobjecttopivot(_obj, objbbox.min);
                    _obj.geometry.applyMatrix4(
                      new THREE.Matrix4().makeTranslation(-objbbox.min.x, -objbbox.min.y, -objbbox.min.z),
                    );
                  });

                  
                }
              }
              if (entity.type3d == 'position') {
                const origs: THREE.Vector3[] = [];
                this._object_ids[i].objects.forEach((element) => {
                  const obj: any = this._scene.getObjectByName(element.object_id);
                  if (obj) {
                    origs.push(obj.position.clone());
                  } else {
                    origs.push(new THREE.Vector3(0, 0, 0));
                  }
                });
                this._positionoriginals[i] = origs;
                this._positionvalues[i] = { x: NaN, y: NaN, z: NaN };
                this._updateposition(entity, i);
              }
              if (entity.type3d == 'cover' && entity.cover && entity.cover.doortype === 'curtain') {
                const leftName = entity.cover.pane_left;
                const rightName = entity.cover.pane_right;
                const left = leftName ? this._scene.getObjectByName(leftName) : null;
                const right = rightName ? this._scene.getObjectByName(rightName) : null;
                if (!left || !right) {
                  console.warn(
                    'hass-3d-floorplan: curtain cover <' +
                      entity.entity +
                      "> requires cover.pane_left and cover.pane_right; got '" +
                      leftName +
                      "' and '" +
                      rightName +
                      "'",
                  );
                } else {
                  const leftBox = new THREE.Box3().setFromObject(left);
                  const sizeL = new THREE.Vector3().subVectors(leftBox.max, leftBox.min);
                  let axis: 'x' | 'z';
                  if (entity.cover.axis === 'x' || entity.cover.axis === 'z') {
                    axis = entity.cover.axis;
                  } else {
                    axis = sizeL.x >= sizeL.z ? 'x' : 'z';
                  }
                  this._curtainpanes[i] = {
                    left,
                    right,
                    leftOrig: left.position.clone(),
                    rightOrig: right.position.clone(),
                    axis,
                  };
                  this._updatecover(entity, this._states[i], i);
                }
              } else if (entity.type3d == 'cover') {
                const pane: THREE.Mesh = this._scene.getObjectByName(entity.cover.pane) as THREE.Mesh;

                if (pane) {
                  this._object_ids[i].objects.forEach((element) => {
                    let _obj: any = this._scene.getObjectByName(element.object_id);
                    let objbbox = new THREE.Box3().setFromObject(_obj);
                    this._slidingdoorposition[i].push(objbbox.min);
                    this._centerobjecttopivot(_obj, objbbox.min);
                    _obj.geometry.applyMatrix4(
                      new THREE.Matrix4().makeTranslation(-objbbox.min.x, -objbbox.min.y, -objbbox.min.z),
                    );
                  });

                  let boxpane: THREE.Box3 = new THREE.Box3().setFromObject(pane);

                  let panevertices: THREE.Vector3[] = [];

                  switch (entity.cover.side) {
                    case 'up':
                      panevertices = [
                        new THREE.Vector3(boxpane.min.x, boxpane.max.y, boxpane.min.z), 
                        new THREE.Vector3(boxpane.min.x, boxpane.max.y, boxpane.max.z), 
                        new THREE.Vector3(boxpane.max.x, boxpane.max.y, boxpane.min.z), 
                        new THREE.Vector3(boxpane.max.x, boxpane.max.y, boxpane.max.z), 
                      ];
                      break;
                    case 'down':
                      panevertices = [
                        new THREE.Vector3(boxpane.min.x, boxpane.min.y, boxpane.min.z), 
                        new THREE.Vector3(boxpane.min.x, boxpane.min.y, boxpane.max.z), 
                        new THREE.Vector3(boxpane.max.x, boxpane.min.y, boxpane.min.z), 
                        new THREE.Vector3(boxpane.max.x, boxpane.min.y, boxpane.max.z), 
                      ];
                      break;
                  }

                  panevertices.sort((firstel, secondel) => {
                    if (firstel.x < secondel.x) {
                      return -1;
                    }
                    if (firstel.x > secondel.x) {
                      return 1;
                    }
                    return 0;
                  });

                  const coverplane = new THREE.Plane();

                  coverplane.setFromCoplanarPoints(panevertices[2], panevertices[1], panevertices[0]);

                  const clipPlanes = [coverplane];

                  this._object_ids[i].objects.forEach((element) => {
                    let _obj: any = this._scene.getObjectByName(element.object_id);
                    (_obj.material as THREE.Material).clippingPlanes = clipPlanes;
                  });

                  

                  if (this._config.shadow) {
                    if (this._config.shadow == 'yes') {
                      (pane.material as THREE.Material).clipShadows = true;
                    } else {
                      (pane.material as THREE.Material).clipShadows = false;
                    }
                  }

                  
                  

                  this._updatecover(entity, this._states[i], i);
                }
              }
              if (entity.type3d == 'light') {
                
                this._object_ids[i].objects.forEach((element) => {
                  const _foundobject: any = this._scene.getObjectByName(element.object_id);
                  if (_foundobject) {
                    const box: THREE.Box3 = new THREE.Box3();
                    box.setFromObject(_foundobject);

                    let light = new THREE.Light();

                    let x: number, y: number, z: number;

                    x = (box.max.x - box.min.x) / 2 + box.min.x;
                    z = (box.max.z - box.min.z) / 2 + box.min.z;
                    y = (box.max.y - box.min.y) / 2 + box.min.y;

                    if (entity.light.vertical_alignment) {
                      switch (entity.light.vertical_alignment) {
                        case 'top':
                          y = box.max.y;
                          break;
                        case 'middle':
                          y = (box.max.y - box.min.y) / 2 + box.min.y;
                          break;
                        case 'bottom':
                          y = box.min.y;
                          break;
                      }
                    }

                    let decay: number;
                    let distance: number;

                    if (entity.light.decay) {
                      decay = Number(entity.light.decay);
                    } else {
                      decay = 2;
                    }

                    if (entity.light.distance) {
                      distance = Number(entity.light.distance);
                    } else {
                      distance = 600;
                    }

                    if (entity.light.light_target || entity.light.light_direction) {
                      const angle = entity.light.angle ? THREE.MathUtils.degToRad(entity.light.angle) : Math.PI / 10;

                      const slight: THREE.SpotLight = new THREE.SpotLight(
                        new THREE.Color('#ffffff'),
                        0,
                        distance,
                        angle,
                        0.5,
                        decay,
                      );
                      
                      this._levels[_foundobject.userData.level].add(slight);
                      let target = new THREE.Object3D();
                      
                      this._levels[_foundobject.userData.level].add(target);
                      slight.position.set(x, y, z);
                      if (entity.light.light_direction) {
                        target.position.set(
                          x + entity.light.light_direction.x,
                          y + entity.light.light_direction.y,
                          z + entity.light.light_direction.z,
                        );
                      } else {
                        const tobj: THREE.Object3D = this._scene.getObjectByName(entity.light.light_target);

                        if (tobj) {
                          const tbox: THREE.Box3 = new THREE.Box3();
                          tbox.setFromObject(tobj);

                          let tx: number, ty: number, tz: number;

                          tx = (tbox.max.x - tbox.min.x) / 2 + tbox.min.x;
                          tz = (tbox.max.z - tbox.min.z) / 2 + tbox.min.z;
                          ty = (tbox.max.y - tbox.min.y) / 2 + tbox.min.y;

                          target.position.set(tx, ty, tz);
                        }
                      }

                      if (target) {
                        slight.target = target;
                      }

                      light = slight;
                    } else {
                      const plight: THREE.PointLight = new THREE.PointLight(
                        new THREE.Color('#ffffff'),
                        0,
                        distance,
                        decay,
                      );
                      this._levels[_foundobject.userData.level].add(plight);
                      plight.position.set(x, y, z);
                      light = plight;
                    }

                    this._setNoShadowLight(_foundobject);
                    _foundobject.traverseAncestors(this._setNoShadowLight.bind(this));

                    
                    
                    
                    if (entity.light.shadow == 'no' || this._shadowLightCount >= this._availableshadows) {
                      if (entity.light.shadow != 'no' && this._shadowLightCount === this._availableshadows) {
                        console.warn(
                          'hass-3d-floorplan: shadow-casting light limit (' +
                            this._availableshadows +
                            ') reached; remaining lights will not cast shadows',
                        );
                        this._shadowLightCount++; 
                      }
                      light.castShadow = false;
                    } else {
                      light.castShadow = true;
                      light.shadow.bias = -0.0001;
                      this._shadowLightCount++;
                    }
                    light.name = element.object_id + '_light';
                  }
                });
              }
              if (entity.type3d == 'color') {
                
                let j = 0;
                this._object_ids[i].objects.forEach((element) => {
                  let _foundobject: any = this._scene.getObjectByName(element.object_id);
                  this._initialmaterial[i][j] = _foundobject.material;
                  if (!Array.isArray(_foundobject.material)) {
                    this._clonedmaterial[i][j] = _foundobject.material.clone();
                  }
                  j = j + 1;
                });
              }
              if (entity.type3d == 'text') {
                
                this._object_ids[i].objects.forEach((element) => {
                  let _foundobject: any = this._scene.getObjectByName(element.object_id);

                  let box: THREE.Box3 = new THREE.Box3();
                  box.setFromObject(_foundobject);

                  let _newobject = _foundobject.clone();

                  
                  _newobject.name = 'f3dobj_' + _foundobject.name;
                  
                  this._levels[_foundobject.userData.level].add(_newobject);
                });
              }
            }
          } catch (error) {
            console.error('hass-3d-floorplan: object issue for entity <' + entity.entity + '>', error);
            throw new Error('Object issue for Entity: <' + entity.entity + '> ' + error);
          }
        });
        this._config.entities.forEach((entity, i) => {
          if (entity.entity !== '') {
            if (entity.type3d == 'light') {
              this._updatelight(entity, i);
            } else if (entity.type3d == 'color') {
              this._updatecolor(entity, i);
            } else if (entity.type3d == 'hide') {
              this._updatehide(entity, i);
            } else if (entity.type3d == 'show') {
              this._updateshow(entity, i);
            } else if (entity.type3d == 'door') {
              this._updatedoor(entity, i);
            } else if (entity.type3d == 'text') {
              this._canvas[i] = this._createTextCanvas(entity.text, this._text[i], this._unit_of_measurement[i]);
              this._updatetext(entity, this._text[i], this._canvas[i], this._unit_of_measurement[i]);
            } else if (entity.type3d == 'rotate') {
              this._rotatecalc(entity, i);
            } else if (entity.type3d == 'room') {
              this._createroom(entity, i);
              this._updateroom(entity, this._spritetext[i], this._unit_of_measurement[i], i);
            } else if (entity.type3d == 'icon') {
              this._createicon(entity, i);
            } else if (entity.type3d == 'screen') {
              this._createscreen(entity, i);
            }
          }
        });
      }
      this._log('Add 3D Object End');
    } catch (e) {
      console.error('hass-3d-floorplan: error adding 3D object', e);
      throw new Error('Error adding 3D Object: ' + e);
    }
  }

  

  private _manageZoom(): void {
    if (this._config.zoom_areas) {
      this._config.zoom_areas.forEach((element) => {
        

        if (element.object_id && element.object_id != '') {
          let _foundobject: any = this._scene.getObjectByName(element.object_id);

          if (_foundobject && _foundobject instanceof THREE.Mesh) {
            const _targetMesh: THREE.Mesh = _foundobject as THREE.Mesh;
            let targetBox = new THREE.Box3().setFromObject(_targetMesh);

            

            let targetVector: THREE.Vector3 = new THREE.Vector3();
            targetVector.addVectors(targetBox.min, targetBox.max.sub(targetBox.min).multiplyScalar(0.5));

            let positionVector: THREE.Vector3;
            if (element.direction) {
              positionVector = new THREE.Vector3(element.direction.x, element.direction.y, element.direction.z);
            } else {
              positionVector = new THREE.Vector3(0, 1, 0);
            }
            positionVector.normalize();
            positionVector.multiplyScalar(element.distance ? element.distance : 500);
            positionVector.add(targetVector);

            let rotationVector: THREE.Vector3;
            if (element.rotation) {
              rotationVector = new THREE.Vector3(element.rotation.x, element.rotation.y, element.rotation.z);
            } else {
              rotationVector = new THREE.Vector3(0, 0, 0);
            }

            this._zoom.push({
              name: element.zoom,
              target: targetVector,
              position: positionVector,
              rotation: rotationVector,
              level: element.level,
            });
          }
        }
      });

      render(this._getZoomBar(), this._zoombar);
    }
  }

  private _createroom(entity: Hass3dFloorplanConfig, i: number): void {
    

    this._log('Create Room');

    const elevation: number = entity.room.elevation ? entity.room.elevation : 250;
    const transparency: number = entity.room.transparency ? entity.room.transparency : 50;
    const color: string = entity.room.color ? entity.room.color : '#ffffff';

    const _foundroom: THREE.Object3D = this._scene.getObjectByName(entity.object_id);

    if (_foundroom) {
      if (_foundroom.name.includes('room') && _foundroom instanceof THREE.Mesh) {
        const _roomMesh: THREE.Mesh = _foundroom as THREE.Mesh;

        if (_roomMesh.geometry instanceof THREE.BufferGeometry) {
          let oldRoomBox = new THREE.Box3().setFromObject(_roomMesh);
          this._centerobjecttopivot(_roomMesh, oldRoomBox.min);
          _roomMesh.geometry.applyMatrix4(
            new THREE.Matrix4().makeTranslation(-oldRoomBox.min.x, -oldRoomBox.min.y, -oldRoomBox.min.z),
          );

          let newRoomBox: THREE.Box3 = new THREE.Box3().setFromObject(_roomMesh);

          const expansion: THREE.Vector3 = new THREE.Vector3(0, elevation / 2, 0);
          newRoomBox.expandByVector(expansion);

          const dimensions = new THREE.Vector3().subVectors(newRoomBox.max, newRoomBox.min);
          const newRoomGeometry: THREE.BoxBufferGeometry = new THREE.BoxBufferGeometry(
            dimensions.x - 4,
            dimensions.y - 4,
            dimensions.z - 4,
          );

          
          const meshPosition = oldRoomBox.min.clone();
          
          meshPosition.y += 2;
          meshPosition.x += 2;
          meshPosition.z += 2;

          
          
          

          const newRoomMaterial: THREE.MeshPhongMaterial = new THREE.MeshPhongMaterial({
            color: 0xff0000,
            opacity: 0,
            transparent: true,
          });

          newRoomMaterial.depthWrite = false;
          newRoomMaterial.color.set(new THREE.Color(color));
          newRoomMaterial.emissive.set(new THREE.Color(color));
          newRoomMaterial.opacity = (100 - transparency) / 100;

          newRoomMaterial.needsUpdate = true;

          const newRoomMesh: THREE.Mesh = new THREE.Mesh(newRoomGeometry, newRoomMaterial);

          newRoomMesh.name = this._rooms[i];

          const newSprite: THREE.Sprite = new THREE.Sprite();

          newSprite.name = this._sprites[i];

          this._canvas[i] = this._createTextCanvas(entity.room, this._spritetext[i], this._unit_of_measurement[i]);

          const sprite_width: number = entity.room.width ? entity.room.width : 150;
          const sprite_height: number = entity.room.height ? entity.room.height : 75;
          newSprite.scale.set(sprite_width, sprite_height, 5);

          

          const spritePosition = new THREE.Vector3(
            meshPosition.x + dimensions.x / 2,
            newRoomBox.max.y + elevation / 2 + sprite_height / 2,
            meshPosition.z + dimensions.z / 2,
          );
          newSprite.visible = false;

          if (entity.room.label) {
            if (entity.room.label == 'yes') {
              newSprite.visible = true;
            }
          }

          
          this._levels[_roomMesh.userData.level].add(newSprite);
          this._levels[_roomMesh.userData.level].add(newRoomMesh);

          newRoomBox = new THREE.Box3().setFromObject(newRoomMesh);
          this._centerobjecttopivot(newRoomMesh, newRoomBox.min);
          newRoomMesh.geometry.applyMatrix4(
            new THREE.Matrix4().makeTranslation(-newRoomBox.min.x, -newRoomBox.min.y, -newRoomBox.min.z),
          );

          
          

          newRoomMesh.position.set(meshPosition.x, meshPosition.y, meshPosition.z);
          newSprite.position.set(spritePosition.x, spritePosition.y, spritePosition.z);

          this._updateroomcolor(entity, i);
        }
      }
    }

    return;
  }

  private _updateroom(entity: Hass3dFloorplanConfig, text: string, uom: string, i: number): void {
    

    const _roomMesh: THREE.Object3D = this._scene.getObjectByName(this._rooms[i]);
    const _roomSprite: THREE.Object3D = this._scene.getObjectByName(this._sprites[i]);
    const _roomCanvas: HTMLCanvasElement = this._canvas[i];

    if (_roomMesh && entity) {
      let roomsprite: THREE.Sprite = _roomSprite as THREE.Sprite;

      this._updateTextCanvas(entity.room, _roomCanvas, text + uom);

      this._applyTextCanvasSprite(_roomCanvas, roomsprite);
    }
  }

  private _updatecover(item: Hass3dFloorplanConfig, state: string, i: number): void {
    if (this._position[i] == null) {
      if (state == 'open') {
        this._position[i] = 100;
      }
      if (state == 'closed') {
        this._position[i] = 0;
      }
    }

    if (this._curtainpanes && this._curtainpanes[i]) {
      const invert = item.cover.invert === 'yes' || item.cover.direction === 'inner';
      this._translatecurtain(i, this._position[i], state, invert);
      this._renderer.shadowMap.needsUpdate = true;
      return;
    }

    let pane = this._scene.getObjectByName(item.cover.pane);
    if (!pane) {
      pane = this._scene.getObjectByName(this._object_ids[i].objects[0].object_id);
    }


    const invert = item.cover.invert === 'yes' || item.cover.direction === 'inner';
    this._translatedoor(pane, this._position[i], item.cover.side, i, state, invert);
    this._renderer.shadowMap.needsUpdate = true;
  }

  private _translatecurtain(index: number, percentage: number, state: string, invert: boolean): void {
    const curtain = this._curtainpanes[index];
    if (!curtain) return;

    let pct = Number(percentage);
    if (!isFinite(pct)) pct = 0;
    if (pct < 0) pct = 0;
    if (pct > 100) pct = 100;

    if (state === 'closed' || state === 'off') pct = 0;

    const open = pct / 100;

    const leftBox = new THREE.Box3().setFromObject(curtain.left);
    const rightBox = new THREE.Box3().setFromObject(curtain.right);
    const leftSize = new THREE.Vector3().subVectors(leftBox.max, leftBox.min);
    const rightSize = new THREE.Vector3().subVectors(rightBox.max, rightBox.min);

    const axis = curtain.axis;
    const leftTravel = (axis === 'x' ? leftSize.x : leftSize.z) * open;
    const rightTravel = (axis === 'x' ? rightSize.x : rightSize.z) * open;
    const sign = invert ? -1 : 1;

    const leftTarget = curtain.leftOrig.clone();
    const rightTarget = curtain.rightOrig.clone();
    if (axis === 'x') {
      leftTarget.x -= sign * leftTravel;
      rightTarget.x += sign * rightTravel;
    } else {
      leftTarget.z -= sign * leftTravel;
      rightTarget.z += sign * rightTravel;
    }

    if (!leftTarget.equals(curtain.left.position)) {
      new TWEEN.Tween(curtain.left.position)
        .to(leftTarget, 1200)
        .easing(TWEEN.Easing.Cubic.InOut)
        .onComplete(() => this._startOrStopAnimationLoop())
        .start();
    }
    if (!rightTarget.equals(curtain.right.position)) {
      new TWEEN.Tween(curtain.right.position)
        .to(rightTarget, 1200)
        .easing(TWEEN.Easing.Cubic.InOut)
        .onComplete(() => this._startOrStopAnimationLoop())
        .start();
    }
    this._startOrStopAnimationLoop();
  }

  private _readPositionAxis(
    primaryEntity: string,
    axisEntity: string | undefined,
    axisAttribute: string | undefined,
    fallback: number,
  ): number {
    if (axisEntity) {
      const st = this._hass.states[axisEntity];
      if (!st) return fallback;
      const n = Number(st.state);
      return isFinite(n) ? n : fallback;
    }
    if (axisAttribute) {
      const st = this._hass.states[primaryEntity];
      if (!st) return fallback;
      const v = st.attributes ? st.attributes[axisAttribute] : undefined;
      const n = Number(v);
      return isFinite(n) ? n : fallback;
    }
    return fallback;
  }

  private _updateposition(entity: Hass3dFloorplanConfig, i: number): boolean {
    const p = entity.position;
    const origs = this._positionoriginals ? this._positionoriginals[i] : null;
    if (!p || !origs) return false;

    const rawX = this._readPositionAxis(entity.entity, p.x_entity, p.x_attribute, NaN);
    const primaryState = this._hass.states[entity.entity];
    const primaryNumeric = primaryState ? Number(primaryState.state) : NaN;
    const xSrc = isFinite(rawX) ? rawX : primaryNumeric;
    const ySrc = this._readPositionAxis(entity.entity, p.y_entity, p.y_attribute, 0);
    const zSrc = this._readPositionAxis(entity.entity, p.z_entity, p.z_attribute, 0);

    const srcVec: { [k: string]: number } = {
      x: isFinite(xSrc) ? xSrc : 0,
      y: ySrc,
      z: zSrc,
    };

    const map = p.axis_map || { x: 'x', y: 'y', z: 'z' };
    const mapped = {
      x: srcVec[map.x] !== undefined ? srcVec[map.x] : 0,
      y: srcVec[map.y] !== undefined ? srcVec[map.y] : 0,
      z: srcVec[map.z] !== undefined ? srcVec[map.z] : 0,
    };

    const scale = p.scale !== undefined ? Number(p.scale) : 1;
    const offsetX = p.offset && p.offset.x !== undefined ? Number(p.offset.x) : 0;
    const offsetY = p.offset && p.offset.y !== undefined ? Number(p.offset.y) : 0;
    const offsetZ = p.offset && p.offset.z !== undefined ? Number(p.offset.z) : 0;

    const finalX = mapped.x * scale + offsetX;
    const finalY = mapped.y * scale + offsetY;
    const finalZ = mapped.z * scale + offsetZ;

    const last = this._positionvalues ? this._positionvalues[i] : null;
    if (last && last.x === finalX && last.y === finalY && last.z === finalZ) {
      return false;
    }
    if (this._positionvalues) {
      this._positionvalues[i] = { x: finalX, y: finalY, z: finalZ };
    }

    this._object_ids[i].objects.forEach((element, k) => {
      const obj: any = this._scene.getObjectByName(element.object_id);
      if (!obj) return;
      const orig = origs[k] || new THREE.Vector3(0, 0, 0);
      obj.position.set(orig.x + finalX, orig.y + finalY, orig.z + finalZ);
    });
    return true;
  }

  private _resolveIconSource(entity: Hass3dFloorplanConfig, i: number): string {
    if (!entity.icon) return '';
    const state = this._states[i];

    if (Array.isArray(entity.icon.conditions)) {
      for (const cond of entity.icon.conditions) {
        if (cond && cond.state === state) {
          return cond.image || '';
        }
      }
    }

    const source = entity.icon.source;
    if (source === 'entity_picture') {
      const st = this._hass.states[entity.entity];
      if (st && st.attributes && st.attributes.entity_picture) {
        return st.attributes.entity_picture;
      }
      return '';
    }
    if (typeof source === 'string' && source.length > 0) {
      return source;
    }
    return '';
  }

  private _createicon(entity: Hass3dFloorplanConfig, i: number): void {
    if (!entity.icon) {
      console.warn(
        'hass-3d-floorplan: type3d: icon on <' + entity.entity + '> requires an "icon:" block; skipping',
      );
      return;
    }

    const firstObj = this._object_ids[i] && this._object_ids[i].objects
      ? this._object_ids[i].objects[0]
      : null;
    if (!firstObj) return;
    const anchor: any = this._scene.getObjectByName(firstObj.object_id);
    if (!anchor) {
      console.warn(
        'hass-3d-floorplan: type3d: icon on <' +
          entity.entity +
          '> could not find anchor object <' +
          firstObj.object_id +
          '>',
      );
      return;
    }

    const box = new THREE.Box3().setFromObject(anchor);
    const size = new THREE.Vector3().subVectors(box.max, box.min);

    const sizeW =
      entity.icon.size && entity.icon.size.width !== undefined ? Number(entity.icon.size.width) : 100;
    const sizeH =
      entity.icon.size && entity.icon.size.height !== undefined ? Number(entity.icon.size.height) : 100;

    const sprite = new THREE.Sprite();
    sprite.name = this._icons[i];
    sprite.scale.set(sizeW, sizeH, 1);

    const offX = entity.icon.offset && entity.icon.offset.x !== undefined ? Number(entity.icon.offset.x) : 0;
    const offY =
      entity.icon.offset && entity.icon.offset.y !== undefined ? Number(entity.icon.offset.y) : sizeH / 2;
    const offZ = entity.icon.offset && entity.icon.offset.z !== undefined ? Number(entity.icon.offset.z) : 0;

    sprite.position.set(
      box.min.x + size.x / 2 + offX,
      box.max.y + offY,
      box.min.z + size.z / 2 + offZ,
    );
    sprite.visible = false;

    const level =
      anchor.userData && typeof anchor.userData.level === 'number' ? anchor.userData.level : 0;
    if (this._levels[level]) {
      this._levels[level].add(sprite);
    } else {
      this._scene.add(sprite);
    }

    this._updateicon(entity, i);
  }

  private _updateicon(entity: Hass3dFloorplanConfig, i: number): boolean {
    if (!this._icons[i]) return false;
    const sprite = this._scene.getObjectByName(this._icons[i]) as THREE.Sprite;
    if (!sprite) return false;

    const url = this._resolveIconSource(entity, i);
    const hideOnUnavailable = entity.icon && entity.icon.hide_on_unavailable === 'yes';
    const st = this._hass.states[entity.entity];
    const stateVal = st ? st.state : 'unavailable';

    if (url === '' || (hideOnUnavailable && (stateVal === 'unavailable' || stateVal === 'unknown'))) {
      if (sprite.visible) {
        sprite.visible = false;
        return true;
      }
      return false;
    }

    if (url === this._iconurls[i] && sprite.material && (sprite.material as THREE.SpriteMaterial).map) {
      if (!sprite.visible) {
        sprite.visible = true;
        return true;
      }
      return false;
    }

    this._iconurls[i] = url;
    this._applyIconUrl(url, sprite);
    return true;
  }

  private _applyIconUrl(url: string, sprite: THREE.Sprite): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const texture = new THREE.Texture(img);
        texture.needsUpdate = true;

        const oldMat = sprite.material as THREE.SpriteMaterial | undefined;
        if (oldMat && oldMat.map && oldMat.map.dispose) oldMat.map.dispose();
        if (oldMat && oldMat.dispose) oldMat.dispose();

        sprite.material = new THREE.SpriteMaterial({ map: texture, transparent: true });
        sprite.visible = true;
        this._render();
      } catch (err) {
        console.warn('hass-3d-floorplan: icon texture apply failed for ' + url, err);
      }
    };
    img.onerror = () => {
      console.warn('hass-3d-floorplan: icon image failed to load: ' + url);
    };
    img.src = url;
  }

  private _resolveScreenUrl(entity: Hass3dFloorplanConfig): string {
    if (!entity.screen) return '';
    const source = entity.screen.source;
    if (!source || source === 'entity_picture') {
      const st = this._hass.states[entity.entity];
      if (st && st.attributes && st.attributes.entity_picture) {
        return st.attributes.entity_picture;
      }
      return '';
    }
    if (typeof source === 'string' && source.length > 0) {
      return source;
    }
    return '';
  }

  private _createscreen(entity: Hass3dFloorplanConfig, i: number): void {
    if (!this._screens[i]) return;
    const mesh: any = this._scene.getObjectByName(this._screens[i]);
    if (!mesh) {
      console.warn(
        'hass-3d-floorplan: type3d: screen on <' +
          entity.entity +
          '> could not find mesh <' +
          this._screens[i] +
          '>',
      );
      return;
    }
    if (!(mesh instanceof THREE.Mesh)) {
      console.warn(
        'hass-3d-floorplan: type3d: screen on <' + entity.entity + '> target is not a mesh; skipping',
      );
      return;
    }
    this._updatescreen(entity, i);
    this._armScreenTimer(entity, i);
  }

  private _armScreenTimer(entity: Hass3dFloorplanConfig, i: number): void {
    const interval = this._screenRefreshIntervals[i];
    if (!interval) return;
    if (this._screenRefreshTimers[i] !== null) {
      clearInterval(this._screenRefreshTimers[i] as any);
    }
    const handle = setInterval(() => {
      if (this._cardObscured) return;
      const url = this._resolveScreenUrl(entity);
      if (!url) return;
      const mesh: any = this._scene.getObjectByName(this._screens[i]);
      if (!mesh || !(mesh instanceof THREE.Mesh)) return;
      const bustedUrl = url + (url.indexOf('?') >= 0 ? '&' : '?') + '_hf3d=' + Date.now();
      this._applyScreenUrl(bustedUrl, mesh, entity, i);
    }, interval);
    this._screenRefreshTimers[i] = handle as any;
  }

  private _updatescreen(entity: Hass3dFloorplanConfig, i: number): boolean {
    if (!this._screens[i]) return false;
    const mesh: any = this._scene.getObjectByName(this._screens[i]);
    if (!mesh || !(mesh instanceof THREE.Mesh)) return false;

    const url = this._resolveScreenUrl(entity);
    if (!url) {
      const fallback = entity.screen && entity.screen.fallback_color;
      if (fallback && (!this._screenurls[i] || this._screenurls[i] !== 'f3d-fallback')) {
        this._applyScreenFallback(mesh, fallback);
        this._screenurls[i] = 'f3d-fallback';
        return true;
      }
      return false;
    }

    if (url === this._screenurls[i]) return false;
    this._screenurls[i] = url;
    this._applyScreenUrl(url, mesh, entity, i);
    return true;
  }

  private _applyScreenFallback(mesh: THREE.Mesh, color: string): void {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) });
    mat.name = 'f3dmat' + mesh.name;
    const oldMat = mesh.material as any;
    if (oldMat && oldMat.map && oldMat.map.dispose) oldMat.map.dispose();
    if (oldMat && oldMat.dispose && oldMat.name && oldMat.name.startsWith('f3dmat')) oldMat.dispose();
    mesh.material = mat;
  }

  private _applyScreenUrl(
    url: string,
    mesh: THREE.Mesh,
    entity: Hass3dFloorplanConfig,
    _i: number,
  ): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const fileExt = this._config.objfile ? this._config.objfile.split('?')[0].split('.').pop() : '';
    img.onload = () => {
      try {
        const texture = new THREE.Texture(img);
        if (fileExt === 'glb') texture.flipY = false;
        texture.needsUpdate = true;

        const oldMat = mesh.material as any;
        if (oldMat && oldMat.name && oldMat.name.startsWith('f3dmat')) {
          if (oldMat.map && oldMat.map.dispose) oldMat.map.dispose();
          (oldMat as THREE.MeshBasicMaterial).map = texture;
          (oldMat as THREE.MeshBasicMaterial).needsUpdate = true;
        } else {
          const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
          mat.name = 'f3dmat' + mesh.name;
          mesh.material = mat;
        }
        this._render();
      } catch (err) {
        console.warn('hass-3d-floorplan: screen texture apply failed for ' + url, err);
      }
    };
    img.onerror = () => {
      console.warn('hass-3d-floorplan: screen image failed to load: ' + url);
      const fallback = entity.screen && entity.screen.fallback_color;
      if (fallback) {
        this._applyScreenFallback(mesh, fallback);
      }
    };
    img.src = url;
  }

  private _clearScreenRefreshTimers(): void {
    if (!this._screenRefreshTimers) return;
    for (let i = 0; i < this._screenRefreshTimers.length; i++) {
      const h = this._screenRefreshTimers[i];
      if (h !== null) {
        clearInterval(h as any);
        this._screenRefreshTimers[i] = null;
      }
    }
  }

  private _createTextCanvas(entity: Hass3dFloorplanConfig, text: string, uom: string): HTMLCanvasElement {
    const canvas = document.createElement('canvas');

    this._updateTextCanvas(entity, canvas, text + uom);

    return canvas;
  }

  private _updateTextCanvas(entity: Hass3dFloorplanConfig, canvas: HTMLCanvasElement, text: string): void {
    

    const ctx = canvas.getContext('2d');

    
    let fontSize = 56;
    ctx.font = `${fontSize}px ${entity.font ? entity.font : 'monospace'}`;

    const textMetrics = ctx.measureText(text);

    let width = textMetrics.width;
    let height = fontSize;

    let perct = 1.0;
    if (entity.span) {
      perct = parseFloat(entity.span) / 100.0;
    }
    

    width = width / perct;
    height = height / perct;
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';

    
    ctx.font = `${fontSize}px ${entity.font ? entity.font : 'monospace'}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = entity.textbgcolor ? entity.textbgcolor : 'transparent';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    ctx.fillStyle = entity.textfgcolor ? entity.textfgcolor : 'white';

    ctx.fillText(text, width / 2, height / 2);
  }

  private _applyTextCanvas(canvas: HTMLCanvasElement, object: THREE.Object3D) {
    
    const _foundobject: any = object;
    let fileExt = this._config.objfile.split('?')[0].split('.').pop();

    if (_foundobject instanceof THREE.Mesh) {
      const mat = (_foundobject as THREE.Mesh).material as THREE.MeshBasicMaterial;
      const existingMap: any = mat && mat.map;

      
      
      
      
      if (existingMap instanceof THREE.CanvasTexture && existingMap.image === canvas) {
        existingMap.needsUpdate = true;
        return;
      }

      const texture = new THREE.CanvasTexture(canvas);
      texture.repeat.set(1, 1);

      if (fileExt == 'glb') {
        texture.flipY = false;
      }
      if (mat && mat.name.startsWith('f3dmat')) {
        if (existingMap && existingMap.dispose) existingMap.dispose();
        mat.map = texture;
      } else {
        const material = new THREE.MeshBasicMaterial({
          map: texture,
          transparent: true,
        });
        material.name = 'f3dmat' + _foundobject.name;

        (_foundobject as THREE.Mesh).material = material;
      }
    }
  }

  private _applyTextCanvasSprite(canvas: HTMLCanvasElement, object: THREE.Sprite) {
    

    const mat: any = object.material;
    const existingMap: any = mat && mat.map;

    
    
    if (existingMap instanceof THREE.CanvasTexture && existingMap.image === canvas) {
      existingMap.needsUpdate = true;
      return;
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.repeat.set(1, 1);

    if (mat && mat.name.startsWith('f3dmat')) {
      if (existingMap && existingMap.dispose) existingMap.dispose();
      (object.material as THREE.SpriteMaterial).map = texture;
    } else {
      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
      });
      material.name = 'f3dmat' + object.name;

      object.material = material;
    }
  }

  private _TemperatureToRGB(t: number): number[] {
    let temp = 10000 / t; 
    let r: number, g: number, b: number;
    let rgb: number[] = [0, 0, 0];

    if (temp <= 66) {
      r = 255;
      g = temp;
      g = 99.470802 * Math.log(g) - 161.119568;

      if (temp <= 19) {
        b = 0;
      } else {
        b = temp - 10;
        b = 138.517731 * Math.log(b) - 305.044793;
      }
    } else {
      r = temp - 60;
      r = 329.698727 * Math.pow(r, -0.13320476);

      g = temp - 60;
      g = 288.12217 * Math.pow(g, -0.07551485);

      b = 255;
    }
    rgb = [Math.floor(r), Math.floor(g), Math.floor(b)];
    return rgb;
  }

  private _RGBToHex(r: number, g: number, b: number): string {
    
    let rs: string = r.toString(16);
    let gs: string = g.toString(16);
    let bs: string = b.toString(16);

    if (rs.length == 1) rs = '0' + rs;
    if (gs.length == 1) gs = '0' + gs;
    if (bs.length == 1) bs = '0' + bs;

    return '#' + rs + gs + bs;
  }

  private _updatetext(entity: Hass3dFloorplanConfig, state: string, canvas: HTMLCanvasElement, uom: string): void {
    const _foundobject: any = this._scene.getObjectByName(entity.object_id);

    if (_foundobject) {
      this._updateTextCanvas(entity.text, canvas, state + uom);
      this._applyTextCanvas(canvas, _foundobject);
    }
  }

  private _updatelight(entity: Hass3dFloorplanConfig, i: number): void {
    

    this._object_ids[i].objects.forEach((element) => {
      const light: any = this._scene.getObjectByName(element.object_id + '_light');

      if (!light) {
        return;
      }
      let max: number;

      if (entity.light.lumens) {
        max = entity.light.lumens;
      } else {
        max = 800;
      }

      if (this._states[i] == 'on') {
        if (this._brightness[i] != -1) {
          light.intensity = 0.003 * max * (this._brightness[i] / 255);
        } else {
          light.intensity = 0.003 * max;
        }
        if (!this._color[i]) {
          if (entity.light.color) {
            light.color = new THREE.Color(entity.light.color);
          } else {
            light.color = new THREE.Color('#ffffff');
          }
        } else {
          light.color = new THREE.Color(this._RGBToHex(this._color[i][0], this._color[i][1], this._color[i][2]));
        }
      } else {
        light.intensity = 0;
        
      }
      if (this._config.extralightmode) {
        if (this._config.extralightmode == 'yes') {
          this._manage_light_shadows(entity, light);
        }
      }
      this._renderer.shadowMap.needsUpdate = true;
    });
  }

  private _manage_light_shadows(entity: Hass3dFloorplanConfig, light: THREE.Light): void {
    if (this._config.shadow == 'yes') {
      if (entity.light.shadow == 'yes') {
        if (light.intensity > 0) {
          light.castShadow = true;
        } else {
          light.castShadow = false;
        }
      }
    }
  }

  private _updatedoor(entity: Hass3dFloorplanConfig, i: number): void {
    
    

    const _obj: any = this._scene.getObjectByName(this._object_ids[i].objects[0].object_id);

    let door: THREE.Mesh;

    door = _obj;

    if (door) {
      if (entity.door.doortype) {
        if (entity.door.doortype != 'swing' && entity.door.doortype != 'slide') {
          throw new Error('Invalid door type: ' + entity.door.doortype + '. Valid types are: swing, slide');
        }

        if (entity.door.doortype == 'swing') {
          this._rotatedoorpivot(entity, i);
        }
        if (entity.door.doortype == 'slide') {

          let pane = this._scene.getObjectByName(entity.door.pane);
          if (!pane) {
            pane = this._scene.getObjectByName(this._object_ids[i].objects[0].object_id);
          }
          let percentage: number;
          if (typeof entity.door.slide_percentage !== 'undefined') {
            percentage = entity.door.slide_percentage;
          } else {
            percentage = entity.door.percentage;
          }



          const slideDirection = entity.door.slide_direction || entity.door.direction;
          const invert = entity.door.invert === 'yes' || slideDirection === 'inner';
          this._translatedoor(
            pane,
            percentage != null ? percentage : 100,
            entity.door.slide_side || entity.door.side,
            i,
            this._states[i],
            invert,
          );
        }
      }
    }
    this._renderer.shadowMap.needsUpdate = true;
    
  }

  private _centerobjecttopivot(object: THREE.Mesh, pivot: THREE.Vector3) {
    

    object.applyMatrix4(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    object.position.copy(pivot);
  }

  private _rotatedoorpivot(entity: Hass3dFloorplanConfig, index: number) {
    

    
    this._object_ids[index].objects.forEach((element) => {
      let _obj: any = this._scene.getObjectByName(element.object_id);

      
      const targetRotation: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
      const direction = entity.door.swing_direction || entity.door.direction;

      if (this._states[index] == 'on') {
        if (direction == 'inner') {
          
          if (this._axis_for_door[index].y == 1) {
            targetRotation.y = (-Math.PI * this._degrees[index]) / 180;
          } else if (this._axis_for_door[index].x == 1) {
            targetRotation.x = (-Math.PI * this._degrees[index]) / 180;
          } else if (this._axis_for_door[index].z == 1) {
            targetRotation.z = (-Math.PI * this._degrees[index]) / 180;
          }
        } else if (direction == 'outer') {
          
          if (this._axis_for_door[index].y == 1) {
            targetRotation.y = (Math.PI * this._degrees[index]) / 180;
          } else if (this._axis_for_door[index].x == 1) {
            targetRotation.x = (Math.PI * this._degrees[index]) / 180;
          } else if (this._axis_for_door[index].z == 1) {
            targetRotation.z = (Math.PI * this._degrees[index]) / 180;
          }
        } else {
          throw new Error('Invalid swing direction: ' + direction + '. Valid directions are: inner, outer');
        }
      }

      if (targetRotation.equals(_obj.rotation)) return;

      new TWEEN.Tween(_obj.rotation)
        .to(targetRotation, 1200)
        .easing(TWEEN.Easing.Cubic.InOut)
        .onComplete(() => {
          
          this._startOrStopAnimationLoop();
        })
        .start();
      this._startOrStopAnimationLoop();
    });

    
  }

  private _translatedoor(
    pane: THREE.Object3D,
    percentage: number,
    side: string,
    index: number,
    doorstate: string,
    invert: boolean = false,
  ) {



    let translate: THREE.Vector3 = new THREE.Vector3(0, 0, 0);

    let size: THREE.Vector3 = new THREE.Vector3();
    let center: THREE.Vector3 = new THREE.Vector3();



    let bbox = new THREE.Box3().setFromObject(pane);

    size.subVectors(bbox.max, bbox.min);

    if (doorstate == 'on' || doorstate == 'open' || doorstate == 'opening' || doorstate == 'closing') {
      if (side == 'left') {
        if (size.x > size.z) {
          translate.z += 0;
          translate.x += (-size.x * percentage) / 100;
          translate.y = 0;
        } else {
          translate.z += (-size.z * percentage) / 100;
          translate.x += 0;
          translate.y += 0;
        }
      } else if (side == 'right') {
        if (size.x > size.z) {
          translate.z += 0;
          translate.x += (+size.x * percentage) / 100;
          translate.y += 0;
        } else {
          translate.z += (+size.z * percentage) / 100;
          translate.x += 0;
          translate.y += 0;
        }
      } else if (side == 'down') {
        translate.y += (-size.y * percentage) / 100;
        translate.x += 0;
        translate.z += 0;
      } else if (side == 'up') {
        translate.y += (+size.y * percentage) / 100;
        translate.x += 0;
        translate.z += 0;
      } else {
        throw new Error('Invalid side: ' + side + '. Valid sides are: up, down, left, right');
      }
      if (invert) {



        translate.negate();
      }
    }

    this._object_ids[index].objects.forEach((element, i) => {
      let _obj: any = this._scene.getObjectByName(element.object_id);
      const originalPosition = this._slidingdoorposition[index][i];

      let targetPosition: THREE.Vector3 = new THREE.Vector3(
        originalPosition.x + translate.x,
        originalPosition.y + translate.y,
        originalPosition.z + translate.z,
      );

      if (targetPosition.equals(_obj.position)) return;

      new TWEEN.Tween(_obj.position)
        .to(targetPosition, 1200)
        .easing(TWEEN.Easing.Cubic.InOut)
        .onComplete(() => {
          
          this._startOrStopAnimationLoop();
        })
        .start();
    });

    this._startOrStopAnimationLoop();
    
  }

  private _updateroomcolor(item: any, index: number): void {
    

    let _room: any = this._scene.getObjectByName(this._rooms[index]);

    const color: string = item.room.color ? item.room.color : '#ffffff';

    if (_room && _room instanceof THREE.Mesh) {
      let i: any;
      let defaultcolor = true;

      const _object: any = _room;

      for (i in item.colorcondition) {
        if (this._states[index] == item.colorcondition[i].state) {
          const colorcond: THREE.Color = new THREE.Color(item.colorcondition[i].color);
          _object.material.color.set(colorcond);
          _object.material.emissive.set(colorcond);
          defaultcolor = false;
          break;
        }
      }
      if (defaultcolor) {
        _object.material.color.set(color);
        _object.material.emissive.set(color);
      }
    }
  }

  private _updatecolor(item: any, index: number): void {
    

    let j = 0;
    this._object_ids[index].objects.forEach((element) => {
      let _object: any = this._scene.getObjectByName(element.object_id);

      if (_object) {
        let i: any;
        let defaultcolor = true;
        for (i in item.colorcondition) {
          if (this._states[index] == item.colorcondition[i].state) {
            const colorarray = item.colorcondition[i].color.split(',');
            let color = '';
            if (colorarray.length == 3) {
              color = this._RGBToHex(Number(colorarray[0]), Number(colorarray[1]), Number(colorarray[2]));
            } else {
              color = item.colorcondition[i].color;
            }
            if (!Array.isArray(_object.material)) {
              _object.material = this._clonedmaterial[index][j];
              _object.material.color.set(color);
            }
            defaultcolor = false;
            break;
          }
        }
        if (defaultcolor) {
          if (this._initialmaterial[index][j]) {
            _object.material = this._initialmaterial[index][j];
          }
        }
      }
      j += 1;
    });
  }

  private _updatehide(entity: Hass3dFloorplanConfig, index: number): void {
    
    this._object_ids[index].objects.forEach((element) => {
      
      const _object: any = this._scene.getObjectByName(element.object_id);

      if (_object) {
        if (this._states[index] == entity.hide.state) {
          
          _object.visible = false;
        } else {
          _object.visible = true;
        }
      }
    });
    this._renderer.shadowMap.needsUpdate = true;
  }

  private _updateshow(entity: Hass3dFloorplanConfig, index: number): void {
    
    this._object_ids[index].objects.forEach((element) => {
      const _object: any = this._scene.getObjectByName(element.object_id);

      if (_object) {
        if (this._states[index] == entity.show.state) {
          _object.visible = true;
        } else {
          
          _object.visible = false;
        }
      }
    });
    this._renderer.shadowMap.needsUpdate = true;
  }

  

  
  protected shouldUpdate(_changedProps: PropertyValues): boolean {
    return true;
    
  }

  private _rotatecalc(entity: Hass3dFloorplanConfig, i: number) {
    let j = this._rotation_index.indexOf(i);

    
    this._rotation_state[j] = this._states[i] == 'on' ? 1 : 0;

    
    
    if (this._rotation_state[j] != 0 && this._hass.states[entity.entity].attributes['percentage']) {
      this._rotation_state[j] = this._hass.states[entity.entity].attributes['percentage'] / 100;
    }

    
    if (
      this._rotation_state[j] != 0 &&
      this._hass.states[entity.entity].attributes['direction'] &&
      this._hass.states[entity.entity].attributes['direction'] == 'reverse'
    ) {
      this._rotation_state[j] = 0 - this._rotation_state[j];
    }

    this._startOrStopAnimationLoop();
  }

  private _needsAnimationLoop() {
    
    
    return (
      this._rotation_state.some((item) => item !== 0) ||
      this._rotation_current_speed.some((item) => item !== 0) ||
      TWEEN.getAll().length > 0
    );
  }

  
  private _startOrStopAnimationLoop() {
    if (this._needsAnimationLoop()) {
      if (this._to_animate) return;
      this._to_animate = true;
      this._clock = new THREE.Clock();
      this._renderer.setAnimationLoop(() => this._animationLoop());
    } else {
      this._to_animate = false;
      this._clock = null;
      this._renderer.setAnimationLoop(null);
    }
  }

  private _animationLoop() {
    const clockDelta = this._clock.getDelta();
    let rotateBy = clockDelta * Math.PI * 2;

    this._rotation_state.forEach((target, index) => {
      
      
      const tau = this._rotation_ramp[index];
      const factor = tau > 0 ? 1 - Math.exp(-clockDelta / tau) : 1;
      let current = this._rotation_current_speed[index];
      current += (target - current) * factor;
      
      if (Math.abs(target - current) < 0.001) current = target;
      this._rotation_current_speed[index] = current;

      if (current == 0) return;

      this._object_ids[this._rotation_index[index]].objects.forEach((element) => {
        let _obj = this._scene.getObjectByName(element.object_id);
        if (_obj) {
          switch (this._axis_to_rotate[index]) {
            case 'x':
              _obj.rotation.x += this._round_per_seconds[index] * current * rotateBy;
              break;
            case 'y':
              _obj.rotation.y += this._round_per_seconds[index] * current * rotateBy;
              break;
            case 'z':
              _obj.rotation.z += this._round_per_seconds[index] * current * rotateBy;
              break;
          }
        }
      });
    });

    TWEEN.update();

    this._renderer.shadowMap.needsUpdate = true;
    this._renderer.render(this._scene, this._camera);

    
    this._startOrStopAnimationLoop();
  }

  

  protected render(): TemplateResult | void {
    if (this._config.show_error) {
      return this._showError(localize('common.show_error'));
    }

    let htmlHeight: string;
    if (this._ispanel()) htmlHeight = 'calc(100vh - var(--header-height))';
    else htmlHeight = 'auto';

    return html`
      <ha-card
        tabindex="0"
        .style=${`${
          this._config.style || 'overflow: hidden; width: auto; height: ' + htmlHeight + '; position: relative;'
        }`}
        id="${this._card_id}"
      >
      </ha-card>
    `;
  }

  private _showWarning(warning: string): TemplateResult {
    return html`<hui-warning>${warning}</hui-warning>`;
  }

  private _showError(error: string): TemplateResult {
    const errorCard = document.createElement('hui-error-card');
    errorCard.setConfig({
      type: 'error',
      error,
      origConfig: this._config,
    });

    return html`${errorCard}`;
  }

  
  static get styles(): CSSResultGroup {
    return css``;
  }
}
