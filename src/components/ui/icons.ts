import type { Component } from 'vue'
import Plus from 'vue-material-design-icons/Plus.vue'
import Minus from 'vue-material-design-icons/Minus.vue'
import Close from 'vue-material-design-icons/Close.vue'
import Check from 'vue-material-design-icons/Check.vue'
import Github from 'vue-material-design-icons/Github.vue'
import Cog from 'vue-material-design-icons/Cog.vue'
import ScaleBalance from 'vue-material-design-icons/ScaleBalance.vue'
import Logout from 'vue-material-design-icons/Logout.vue'
import ContentCopy from 'vue-material-design-icons/ContentCopy.vue'
import Home from 'vue-material-design-icons/Home.vue'
import ArrowLeft from 'vue-material-design-icons/ArrowLeft.vue'
import Refresh from 'vue-material-design-icons/Refresh.vue'
import Lock from 'vue-material-design-icons/Lock.vue'
import Delete from 'vue-material-design-icons/Delete.vue'
import Pencil from 'vue-material-design-icons/Pencil.vue'
import Eye from 'vue-material-design-icons/Eye.vue'
import EyeOff from 'vue-material-design-icons/EyeOff.vue'
import Information from 'vue-material-design-icons/Information.vue'
import HelpCircle from 'vue-material-design-icons/HelpCircle.vue'
import VolumeHigh from 'vue-material-design-icons/VolumeHigh.vue'
import VolumeOff from 'vue-material-design-icons/VolumeOff.vue'
import Play from 'vue-material-design-icons/Play.vue'
import Pause from 'vue-material-design-icons/Pause.vue'
import AccountRemove from 'vue-material-design-icons/AccountRemove.vue'
import ShareVariant from 'vue-material-design-icons/ShareVariant.vue'
import ContentSave from 'vue-material-design-icons/ContentSave.vue'

export const icons = {
    Plus,
    Minus,
    Close,
    Check,
    Github,
    Cog,
    ScaleBalance,
    Logout,
    ContentCopy,
    Home,
    ArrowLeft,
    Refresh,
    Lock,
    Delete,
    Pencil,
    Eye,
    EyeOff,
    Information,
    HelpCircle,
    VolumeHigh,
    VolumeOff,
    Play,
    Pause,
    AccountRemove,
    ShareVariant,
    ContentSave,
} satisfies Record<string, Component>

export type IconName = keyof typeof icons
