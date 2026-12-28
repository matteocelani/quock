// Provider marks from lobe-icons (MIT, see src/assets/icons/providers/LICENSE), keyed by the `logo` name in
// providers.json. Metro needs each import spelled out: a new provider is a row there, an icon file, an import and an entry here.

import type React from "react";
import type { SvgProps } from "react-native-svg";
import CloudflareColor from "@/assets/icons/providers/cloudflare-color.svg";
import CohereColor from "@/assets/icons/providers/cohere-color.svg";
import DeepseekColor from "@/assets/icons/providers/deepseek-color.svg";
import GemmaColor from "@/assets/icons/providers/gemma-color.svg";
import HunyuanColor from "@/assets/icons/providers/hunyuan-color.svg";
import Ibm from "@/assets/icons/providers/ibm.svg";
import KimiColor from "@/assets/icons/providers/kimi-color.svg";
import Liquid from "@/assets/icons/providers/liquid.svg";
import MetaColor from "@/assets/icons/providers/meta-color.svg";
import MicrosoftColor from "@/assets/icons/providers/microsoft-color.svg";
import MinimaxColor from "@/assets/icons/providers/minimax-color.svg";
import MistralColor from "@/assets/icons/providers/mistral-color.svg";
import NovaColor from "@/assets/icons/providers/nova-color.svg";
import NvidiaColor from "@/assets/icons/providers/nvidia-color.svg";
import Openai from "@/assets/icons/providers/openai.svg";
import QwenColor from "@/assets/icons/providers/qwen-color.svg";
import Reflection from "@/assets/icons/providers/reflection.svg";
import Xiaomimimo from "@/assets/icons/providers/xiaomimimo.svg";
import Zai from "@/assets/icons/providers/zai.svg";

export type ProviderLogoComponent = React.ComponentType<SvgProps>;

export const PROVIDER_LOGOS: Readonly<Record<string, ProviderLogoComponent>> = {
  "cloudflare-color": CloudflareColor,
  "cohere-color": CohereColor,
  "deepseek-color": DeepseekColor,
  "gemma-color": GemmaColor,
  "hunyuan-color": HunyuanColor,
  ibm: Ibm,
  "kimi-color": KimiColor,
  liquid: Liquid,
  "meta-color": MetaColor,
  "microsoft-color": MicrosoftColor,
  "minimax-color": MinimaxColor,
  "mistral-color": MistralColor,
  "nova-color": NovaColor,
  "nvidia-color": NvidiaColor,
  openai: Openai,
  "qwen-color": QwenColor,
  reflection: Reflection,
  xiaomimimo: Xiaomimimo,
  zai: Zai,
};
