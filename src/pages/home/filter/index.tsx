import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  setNavigationBarTitle,
  Button,
  openURL,
  showActionSheet,
  showModal,
  Image,
} from '@ray-js/ray';
import { useActions, useDevInfo, useProps } from '@ray-js/panel-sdk';
import Svg from '@ray-js/svg';
import ActionSheet from '@ray-js/components-ty-actionsheet';
import Strings from '@/i18n';
import {
  clearFilterReminderCooldown,
  clearFilterReminderSession,
  hasFilterBeenReset,
  shouldClearFilterReminderCooldown,
} from '@/utils/filterReminder';
import styles from './index.module.less';
import productConfig from '../../../configuration/productConfig.json';
import filterConfig from '../../../configuration/filterConfig.json';

export enum FilterType {
  ro,
  pcf,
}

const REMOTE_RESET_PIDS = [
  'yhk26gfskjuyafgh',
  'snqq6cftzk9shssv',
  'lja0jbxm9hdhargs',
  'oekfxto4k2yaglsd',
  'rdrqs27qctf11vmn',
  'z0xsaptrkwdyjy9i',
  'bijpoxamfcgyokmh',
];

let resetImageUrl = '';

function Divider() {
  return <View style={{ height: '2px', width: '90%', backgroundColor: '#e9e9e9' }} />;
}

function Arrow() {
  return (
    <Svg
      style={{ marginLeft: '-10', marginRight: '-40', width: '49px', height: '19px' }}
      viewBox="0 0 5.17 9.44"
    >
      <path
        fill="black"
        fillRule="nonzero"
        d="M5.04 4.44l-4.56 -4.44 -0.47 0.48 4.37 4.24 -4.37 4.24 0.47 0.49 4.57 -4.45c0.02,-0.02 0.05,-0.05 0.06,-0.07 0.11,-0.18 0.07,-0.34 -0.07,-0.49z"
      />
    </Svg>
  );
}

export function FilterManage(props) {
  const devInfo = useDevInfo();
  const pid = devInfo.productId;

  const dpState = useProps(state => state);
  const roFiltertime = dpState.ro_filtertime;
  const pcfFiltertime = dpState.cbpa_filtertime;
  const roFiltertimeDay = dpState.ro_filtertime_day;
  const pcfFiltertimeDay = dpState.cbpa_filtertime_day;
  const { type } = props.location.query;
  const modelStr = dpState.model;
  const actions = useActions();
  const hasFault = dpState.fault !== 0;
  const [resetConfirmVisible, setResetConfirmVisible] = useState(false);
  const [resetCountdown, setResetCountdown] = useState(5);

  useEffect(() => {
    if (!resetConfirmVisible) {
      return undefined;
    }
    setResetCountdown(5);
    const timer = setInterval(() => {
      setResetCountdown(current => {
        if (current <= 1) {
          clearInterval(timer);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [resetConfirmVisible]);

  useEffect(() => {
    if (hasFault) {
      setResetConfirmVisible(false);
    }
  }, [hasFault]);

  const prevFilterTimesRef = useRef<{ ro?: number; pcf?: number }>({});

  // 产品配置
  const { mainUiConfig } = productConfig[pid];
  const configuration = productConfig[pid];
  const product_config =
    configuration.productConfig[modelStr] !== undefined
      ? configuration.productConfig[modelStr]
      : configuration.productConfig.default;
  // 滤芯配置
  const pcf_config =
    filterConfig[product_config.pcfFilter] !== undefined
      ? filterConfig[product_config.pcfFilter]
      : filterConfig.defaultPCF;
  const ro_config =
    filterConfig[product_config.roFilter] !== undefined
      ? filterConfig[product_config.roFilter]
      : filterConfig.defaultRO;
  console.log('pcf', pcf_config);
  console.log('ro', ro_config);

  // RO 或 PCF 任一复位成功（寿命回升）后，清掉该设备的冷却记录，以便重新计。
  // 离开提醒窗口才清会话标记。仍在窗口内时不能因为打开本页就再弹一次。
  useEffect(() => {
    const id = devInfo.devId;
    const prev = prevFilterTimesRef.current;
    const lifeIncreased = hasFilterBeenReset(prev, roFiltertime, pcfFiltertime);
    const leftReminderWindow = shouldClearFilterReminderCooldown(
      roFiltertime,
      pcfFiltertime,
      ro_config.maxDays,
      pcf_config.maxDays
    );
    if (lifeIncreased || leftReminderWindow) {
      clearFilterReminderCooldown(id);
    }
    if (leftReminderWindow) {
      clearFilterReminderSession();
    }
    if (typeof roFiltertime === 'number') {
      prev.ro = roFiltertime;
    }
    if (typeof pcfFiltertime === 'number') {
      prev.pcf = pcfFiltertime;
    }
  }, [roFiltertime, pcfFiltertime, devInfo.devId, ro_config.maxDays, pcf_config.maxDays]);

  const filter = type === '0' ? ro_config : pcf_config;
  const isRoPage = type === '0';
  // dp150 为 true 才支持远程复位。dp17 复位 RO，dp20 复位 PCF；只有 RO 的产品没有 dp20。
  const resetCode = isRoPage ? 'ro_filter_reset' : mainUiConfig.pcf ? 'cbpa_filter_reset' : '';
  const showRemoteReset =
    REMOTE_RESET_PIDS.includes(pid) && dpState.support_remote_reset === true && Boolean(resetCode);
  const isResetting = showRemoteReset && dpState[resetCode] === true;
  const resetDisabled = isResetting || hasFault;
  const title = `${filter.name} ${Strings.getLang('filterTitleSuffix')}`;
  const filterTime = type === '0' ? roFiltertime : pcfFiltertime;
  const filterDays = type === '0' ? roFiltertimeDay : pcfFiltertimeDay;

  if (pid === 'dknfai4pqtl1k2hf') {
    resetImageUrl =
      type === '0'
        ? require('src/images/G46-reset-ro.png')
        : require('src/images/G46-reset-pcf.png');
  } else if (pid === 'kaaz0cxdgvroa6qp') {
    resetImageUrl =
      type === '0'
        ? require('src/images/G810-reset-ro.png')
        : require('src/images/G810-reset-pcf.png');
  } else if (pid === 'wcssrdbcufckhbzk') {
    resetImageUrl =
      type === '0' ? require('src/images/F-reset-ro.png') : require('src/images/F-reset-pcf.png');
  }
  // TODO: 图片待替换
  // else if (pid === 'z0xsaptrkwdyjy9i') { resetImageUrl = type === "0"?require('src/images/F-reset-ro.png'):require('src/images/F-reset-pcf.png')}
  // else if (pid === 'ptrtzvzn3e7u8ijm') { resetImageUrl = type === "0"?require('src/images/FH-reset-ro.png'):require('src/images/FH-reset-pcf.png')}

  const roColor = roFiltertime > 5 ? 'black' : 'red';
  const pcfColor = pcfFiltertime > 5 ? 'black' : 'red';
  const timeColor = type === '0' ? roColor : pcfColor;

  const Popup = ActionSheet.createPopup();

  // 将number转换为时间字符串
  function formatDays(days) {
    // 由于days是剩余天数，需转换为使用天数
    if (days === 0) {
      return Strings.getLang('filterLifeEnded');
    }

    let realDays = 0;
    if (type === '0') {
      // RO
      if (pid === 'dknfai4pqtl1k2hf' || pid === 'rdrqs27qctf11vmn') {
        realDays = 721 - days;
      } else if (pid === 'yhk26gfskjuyafgh') {
        realDays = 731 - days;
      } else {
        realDays = 1081 - days;
      }
    } else {
      // PCF
      realDays = 361 - days;
    }
    return `${realDays} ${Strings.getLang('daysUsed')}`;
  }

  function formatTemplate(template: string, values: Record<string, string | number>) {
    return Object.keys(values).reduce((result, key) => {
      return result.replace(new RegExp(`\\{${key}\\}`, 'g'), String(values[key]));
    }, template);
  }

  function getLocalizedResetGuide() {
    const seconds = filter.resetGuide?.match(/(\d+)\s*seconds?/i)?.[1] || '3';
    return formatTemplate(Strings.getLang('resetGuideTemplate'), {
      filter: filter.name,
      seconds,
    });
  }

  const closeResetConfirm = () => {
    setResetConfirmVisible(false);
  };

  const confirmRemoteReset = () => {
    if (resetCountdown > 0 || hasFault) {
      return;
    }
    setResetConfirmVisible(false);
    actions[resetCode]?.set(true);
  };

  setNavigationBarTitle({ title });

  return (
    <View className={styles.view} style={{ fontFamily: mainUiConfig.font }}>
      <View className={styles.newTempView}>
        <View
          className={styles.circle}
          style={{
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {/* Ray 的 Svg 按属性名原样输出，这里必须用 SVG 原生写法 */}
          {/* eslint-disable react/no-unknown-property */}
          <Svg width="100%" height="100%" viewBox="0 0 160 160">
            <defs>
              <linearGradient id="color" x1="100%" y1="100%" x2="0%" y2="0%">
                <stop
                  offset={`${(95 - filterTime).toString()}%`}
                  stop-color="#ffffff"
                  stop-opacity="1"
                />
                <stop
                  offset={`${(100 - filterTime).toString()}%`}
                  stop-color="rgb(181,224,236)"
                  stop-opacity="1"
                />
                <stop offset="100%" stop-color="rgb(70,166,215)" stop-opacity="1" />
              </linearGradient>
            </defs>
            <circle
              cx="80"
              cy="80"
              r="50"
              stroke="url(#color)"
              stroke-width="27"
              fill="none"
              stroke-linecap="round"
              transform="rotate(225, 80, 80)"
            />
          </Svg>
          {/* eslint-enable react/no-unknown-property */}
        </View>
        <View className={styles.times}>
          <View className={styles.tempUnit} style={{ opacity: '0' }}>
            %
          </View>
          <View className={styles.tempNum} style={{ color: timeColor }}>
            {filterTime}
          </View>
          <View className={styles.tempUnit} style={{ color: timeColor }}>
            %
          </View>
        </View>
      </View>

      <View
        style={{
          fontSize: '15px',
          backgroundColor: '#f0f0f0',
          padding: '10px',
          borderRadius: '8px',
        }}
      >
        {formatDays(filterDays)}
      </View>

      <View className={`${styles.stateAndControlSection} ${styles.baseSection}`}>
        {showRemoteReset && (
          <Button
            className={styles.sectionItem}
            id="remoteReset"
            disabled={resetDisabled}
            onClick={() => {
              if (!resetDisabled) {
                setResetCountdown(5);
                setResetConfirmVisible(true);
              }
            }}
          >
            <View className={styles.arrowText}>
              <Svg
                className={`${styles.sectionTitleLogo} ${isResetting ? styles.resetIconSpin : ''}`}
                width="40"
                height="40"
                viewBox="3 3 18 18"
              >
                <path
                  d="M17.65 6.35A7.95 7.95 0 0 0 12 4a8 8 0 1 0 7.75 10h-2.1A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"
                  fill="#333333"
                />
              </Svg>
              <View className={styles.sectionItemText}>
                <View className={styles.resetLabel}>
                  <View
                    className={`${styles.resetLabelItem} ${
                      isResetting ? styles.labelOut : styles.labelIn
                    }`}
                  >
                    {formatTemplate(Strings.getLang('remoteResetFilter'), { filter: filter.name })}
                  </View>
                  <View
                    className={`${styles.resetLabelItem} ${styles.resetLabelAlt} ${
                      isResetting ? styles.labelIn : styles.labelOut
                    }`}
                  >
                    {Strings.getLang('filterResetting')}
                  </View>
                </View>
              </View>
            </View>
            <View className={styles.loadingSlot}>
              <View
                className={`${styles.slotLayer} ${isResetting ? styles.slotOut : styles.slotIn}`}
              >
                <Svg width="49px" height="19px" viewBox="0 0 5.17 9.44">
                  <path
                    fill="black"
                    fillRule="nonzero"
                    d="M5.04 4.44l-4.56 -4.44 -0.47 0.48 4.37 4.24 -4.37 4.24 0.47 0.49 4.57 -4.45c0.02,-0.02 0.05,-0.05 0.06,-0.07 0.11,-0.18 0.07,-0.34 -0.07,-0.49z"
                  />
                </Svg>
              </View>
              <View
                className={`${styles.slotLayer} ${isResetting ? styles.slotIn : styles.slotOut}`}
              >
                <View className={styles.loadingIcon} />
              </View>
            </View>
          </Button>
        )}

        {showRemoteReset && <Divider />}

        <Button
          className={styles.sectionItem}
          id="PCF"
          disabled={filter === undefined || filter.fogatti === ''}
          onClick={() => {
            /// 暂时只支持独立站商城，后续需要增加亚马逊链接再加入
            openURL({ url: filter.fogatti });
            // showActionSheet({
            //     itemList: ['Amazon', 'MIZUDO Store'],
            //     success(params) {
            //         const url = getFilterLink(modelStr)
            //         if (url !== null) {
            //             if (params.tapIndex===0) {
            //                 openURL({url:url.amazon})
            //             } else if (params.tapIndex===1) {
            //                 openURL({url:url.fogatti})
            //             }
            //         } else {
            //             // TODO: 提示没有对应滤芯
            //         }
            //     },
            // })
          }}
        >
          <View className={styles.arrowText}>
            <Svg className={styles.sectionTitleLogo} width="40" height="40" viewBox="0 0 1024 1024">
              <path
                d="M828.416 1024H195.584c-100.864 0-182.784-81.92-182.784-182.784V481.28c0-100.864 81.92-182.784 182.784-182.784h39.424c14.848 0 27.136 12.288 27.136 27.136s-12.288 27.136-27.136 27.136h-39.424C124.416 352.256 66.56 410.112 66.56 481.28v359.424c0 71.168 57.856 129.024 129.024 129.024h633.344c71.168 0 129.024-57.856 129.024-129.024V481.28c0-71.168-57.856-129.024-129.024-129.024h-37.376c-14.848 0-27.136-12.288-27.136-27.136s12.288-27.136 27.136-27.136h37.376c100.864 0 182.784 81.92 182.784 182.784v359.424c0 101.888-82.432 183.808-183.296 183.808z"
                fill="#333333"
              />
              <path
                d="M643.072 352.256h-256c-14.848 0-27.136-12.288-27.136-27.136s12.288-27.136 27.136-27.136h255.488c14.848 0 27.136 12.288 27.136 27.136s-11.776 27.136-26.624 27.136z"
                fill="#333333"
              />
              <path
                d="M714.24 541.696c-14.848 0-27.136-12.288-27.136-27.136V229.376c0-96.768-78.848-175.104-175.104-175.104S336.896 132.608 336.896 229.376v285.696c0 14.848-12.288 27.136-27.136 27.136s-27.136-12.288-27.136-27.136V229.376C282.624 102.912 385.536 0 512 0c126.464 0 229.376 102.912 229.376 229.376v285.696c0 14.336-12.288 26.624-27.136 26.624z"
                fill="#333333"
              />
              <path
                d="M312.832 549.376m-49.664 0a49.664 49.664 0 1 0 99.328 0 49.664 49.664 0 1 0-99.328 0Z"
                fill="#333333"
              />
              <path
                d="M711.168 549.376m-49.664 0a49.664 49.664 0 1 0 99.328 0 49.664 49.664 0 1 0-99.328 0Z"
                fill="#333333"
              />
            </Svg>
            <View className={styles.sectionItemText}>{Strings.getLang('filterPurchase')}</View>
          </View>
          <Arrow />
        </Button>

        <Divider />

        <Button
          className={styles.sectionItem}
          id="RO"
          onClick={() => {
            console.log('resetImageUrl', resetImageUrl);
            Popup.open({
              header: Strings.getLang('howToResetFilterLifetime'),
              headerStyle: { fontSize: 'large', whiteSpace: 'nowrap' },
              okText: '',
              cancelText: Strings.getLang('confirm'),
              content: (
                <View
                  style={{
                    padding: 16,
                    alignItems: 'center',
                    flexDirection: 'column',
                    display: 'flex',
                  }}
                >
                  <View className={styles.infoBodyText}>{getLocalizedResetGuide()}</View>
                  {resetImageUrl !== '' && (
                    <Image src={resetImageUrl} style={{ margin: '0 auto' }} />
                  )}
                </View>
              ),
            });
          }}
        >
          <View className={styles.arrowText}>
            <Svg className={styles.sectionTitleLogo} width="40" height="40" viewBox="0 0 1024 1024">
              <path
                d="M273.06666667 307.2h477.86666666a34.13333333 34.13333333 0 0 0 0-68.26666667H273.06666667a34.13333333 34.13333333 0 0 0 0 68.26666667z m0 238.93333333h477.86666666a34.13333333 34.13333333 0 0 0 0-68.26666666H273.06666667a34.13333333 34.13333333 0 0 0 0 68.26666666z m273.06666666 170.66666667H273.06666667a34.13333333 34.13333333 0 0 0 0 68.26666667h273.06666666a34.13333333 34.13333333 0 0 0 0-68.26666667z"
                fill="#333303"
              />
              <path
                d="M921.6 107.65653333C921.6 48.29866667 874.1888 0 815.9232 0H208.04266667C149.8112 0 102.4 48.29866667 102.4 107.65653333v808.68693334C102.4 975.70133333 149.8112 1024 208.04266667 1024h464.00853333c1.67253333 0 3.10613333-0.7168 4.7104-0.95573333 9.55733333 1.70666667 19.69493333-0.27306667 27.71626667-6.9632l204.8-170.66666667a33.51893333 33.51893333 0 0 0 11.53706666-29.01333333c0.17066667-1.26293333 0.78506667-2.3552 0.78506667-3.65226667V107.65653333zM170.66666667 916.34346667V107.65653333C170.66666667 85.94773333 187.42613333 68.26666667 208.04266667 68.26666667h607.88053333C836.57386667 68.26666667 853.33333333 85.94773333 853.33333333 107.65653333V750.93333333h-102.4a102.4 102.4 0 0 0-102.4 102.4v102.4H208.04266667c-20.61653333 0-37.376-17.68106667-37.376-39.38986666zM834.1504 819.2L716.8 916.992V853.33333333a34.13333333 34.13333333 0 0 1 34.13333333-34.13333333h83.21706667z"
                fill="#333303"
              />
            </Svg>
            <View className={styles.sectionItemText}>{Strings.getLang('resetGuide')}</View>
          </View>
          <Arrow />
        </Button>
        <Popup.Container />
      </View>

      {resetConfirmVisible && (
        <View className={styles.mask}>
          <View className={styles.dialog}>
            <View className={styles.dialogTitle}>{Strings.getLang('remoteResetTitle')}</View>
            <View className={styles.dialogBody}>
              {formatTemplate(Strings.getLang('remoteResetDesc'), { filter: filter.name })}
            </View>
            <View className={styles.dialogActions}>
              <View
                className={`${styles.dialogBtn} ${styles.dialogCancel}`}
                onClick={closeResetConfirm}
              >
                {Strings.getLang('cancel')}
              </View>
              <View
                className={styles.dialogBtn}
                style={{ color: resetCountdown > 0 ? '#b0b0b0' : mainUiConfig.themeColor }}
                onClick={confirmRemoteReset}
              >
                {resetCountdown > 0
                  ? formatTemplate(Strings.getLang('confirmResetCountdown'), {
                      seconds: resetCountdown,
                    })
                  : Strings.getLang('confirmReset')}
              </View>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

export default FilterManage;
