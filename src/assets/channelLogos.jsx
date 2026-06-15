import logoKBS from './logos/KBS.png'
import logoKBS2 from './logos/KBS2.png'
import logoMBC from './logos/MBC.png'
import logoSBS from './logos/SBS.png'
import logoEBS from './logos/EBS.png'
import logoJTBC from './logos/JTBC.png'
import logoMBN from './logos/MBN.png'
import logoCHANNEL_A from './logos/CHANNEL_A.png'
import logoTV_CHOSUN from './logos/TV_CHOSUN.png'
import logoYTN from './logos/YTN.png'
import logoYONHAP from './logos/YONHAP.png'
import logoTVN from './logos/TVN.png'
import logoWOWTV from './logos/WOWTV.png'

export const CHANNEL_LOGOS = {
  KBS:       { src: logoKBS,        label: 'KBS',       fullName: '한국방송공사' },
  KBS2:      { src: logoKBS2,       label: 'KBS2',      fullName: 'KBS 2TV' },
  MBC:       { src: logoMBC,        label: 'MBC',       fullName: '문화방송' },
  SBS:       { src: logoSBS,        label: 'SBS',       fullName: 'SBS' },
  EBS:       { src: logoEBS,        label: 'EBS',       fullName: '한국교육방송공사' },
  JTBC:      { src: logoJTBC,       label: 'JTBC',      fullName: 'JTBC' },
  MBN:       { src: logoMBN,        label: 'MBN',       fullName: '매일방송' },
  CHANNEL_A: { src: logoCHANNEL_A,  label: '채널A',     fullName: '채널A' },
  TV_CHOSUN: { src: logoTV_CHOSUN,  label: 'TV조선',    fullName: 'TV조선' },
  YTN:       { src: logoYTN,        label: 'YTN',       fullName: 'YTN' },
  YONHAP:    { src: logoYONHAP,     label: '연합뉴스TV', fullName: '연합뉴스TV' },
  TVN:       { src: logoTVN,        label: 'tvN',       fullName: 'tvN' },
  WOWTV:     { src: logoWOWTV,      label: '한경TV',    fullName: '한국경제TV' },
}

export function getChannelLogo(key) {
  return CHANNEL_LOGOS[key]?.src || null
}

export const CHANNEL_LOGO_OPTIONS = Object.entries(CHANNEL_LOGOS)
  .map(([key, { label, fullName }]) => ({ value: key, label: `${label} - ${fullName}` }))
