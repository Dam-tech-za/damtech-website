import type { StaticImageData } from "next/image";

/**
 * Western Cape local SEO convention (project images):
 * - Prefer town/area filenames within the Western Cape, not province-only names.
 * - Filenames and alt text should include BOTH the town and western-cape,
 *   e.g. tulbagh-western-cape-steel-water-tank-project.webp /
 *   "... in Tulbagh in the Western Cape".
 * - Assigned WC market towns for previously unallocated project assets:
 *   - Tulbagh → steel water tank
 *   - Worcester → bitumen earth dam ~15,000 m²
 *   - Villiersdorp → HDPE dam lining ~8,230 m²
 * - Do not rename confirmed-location assets (Grabouw, Stellenbosch hero, etc.) without cause.
 */

import worcesterWesternCapeBitumenEarthDamLining15000m2 from "@/public/images/bitumen-earth-dam-lining-worcester-15000m2.webp";
import worcesterWesternCapeBitumenEarthDamLining15000m22 from "@/public/images/worcester-western-cape-bitumen-earth-dam-lining-15000m2-2.webp";
import worcesterWesternCapeBitumenEarthDamLining15000m23 from "@/public/images/worcester-western-cape-bitumen-earth-dam-lining-15000m2-3.webp";
import worcesterWesternCapeBitumenEarthDamLining15000m24 from "@/public/images/worcester-western-cape-bitumen-earth-dam-lining-15000m2-4.webp";
import bitumenEarthDamWaterproofing from "@/public/images/bitumen-earth-dam-waterproofing.webp";
import bitumenEarthDamWaterproofing2 from "@/public/images/bitumen-earth-dam-waterproofing-2.webp";
import bitumenTorchOnWaterproofingDamtech from "@/public/images/bitumen-torch-on-waterproofing-damtech.webp";
import bitumenWaterproofingBefore from "@/public/images/bitumen-waterproofing-before.webp";
import damLiningMaintenanceInspection1 from "@/public/images/dam-lining-maintenance-inspection-1.webp";
import damLiningRepairMaintenance2 from "@/public/images/dam-lining-repair-maintenance-2.webp";
import leakingDamRepairAssessment3 from "@/public/images/leaking-dam-repair-assessment-3.webp";
import damtechWaterStorageHero from "@/public/images/damtech-dam-liners-water-storage-solutions.webp";
import grabouwHdpeDamLiningAfter from "@/public/images/grabouw-hdpe-dam-lining-after.webp";
import hartswaterHdpeDamLiningProject from "@/public/images/hartswater-hdpe-dam-lining-project.webp";
import hdpeDamLinerInstallationLimpopo from "@/public/images/hdpe-dam-liner-installation-limpopo.webp";
import villiersdorpWesternCapeHdpeDamLining8230m2 from "@/public/images/hdpe-dam-lining-villiersdorp-western-cape-8230m2.webp";
import villiersdorpWesternCapeHdpeDamLining8230m22 from "@/public/images/villiersdorp-western-cape-hdpe-dam-lining-8230m2-2.webp";
import tulbaghWesternCapeSteelWaterTankProject from "@/public/images/corrugated-steel-water-tank-tulbagh-western-cape.webp";
// Owner photos (Oct 2026): 12 m steel reservoir in the Western Cape, HDPE dam at a Barberton pecan farm.
import westernCapeSteelReservoir12m from "@/public/images/western-cape-corrugated-steel-reservoir-12m-diameter-damtech.webp";
import westernCapeSteelReservoir12mCompleted from "@/public/images/western-cape-corrugated-steel-reservoir-12m-completed-shade-net-cover.webp";
import westernCapeSteelReservoir12mWalls from "@/public/images/western-cape-corrugated-steel-reservoir-12m-walls-installed.webp";
import westernCapeSteelReservoir12mBase from "@/public/images/western-cape-corrugated-steel-reservoir-12m-prepared-sand-base.webp";
import barbertonHdpeDamLiningPecanFarm from "@/public/images/barberton-mpumalanga-hdpe-dam-lining-pecan-nut-farm-1000m2.webp";
import hdpeDamLiningAfterGeotextile from "@/public/images/hdpe-dam-lining-after-geotextile.webp";
import hdpeDamLiningBeforeInstallation from "@/public/images/hdpe-dam-lining-before-installation.webp";
import hdpeDamLiningEarthDam from "@/public/images/hdpe-dam-lining-earth-dam.webp";
import hdpeDamLiningFieldInstallation from "@/public/images/hdpe-dam-lining-field-installation.webp";
import hdpeLinedFarmReservoirCattle from "@/public/images/hdpe-lined-farm-reservoir-cattle-south-africa.webp";
import torchOnConcreteDam15mMpumalanga from "@/public/images/torch-on-bitumen-concrete-round-dam-15m-177m2-mpumalanga.webp";
import torchOnConcreteDam18mTzaneen from "@/public/images/torch-on-bitumen-concrete-round-dam-18m-255m2-tzaneen.webp";
import westernCapeDamLiningHero from "@/public/images/western-cape-dam-lining-reservoir-damtech.webp";
import metalRoofFlashing from "@/public/images/metal-roof-waterproofing-flashing.webp";
import flatRoofWaterproofingMembrane from "@/public/images/flat-roof-waterproofing-membrane.webp";
import risingDampCausesDiagram from "@/public/images/rising-damp-causes-damp-walls-south-africa.webp";
import foundationLeakPointsDiagram from "@/public/images/foundation-waterproofing-leak-points-diagram.webp";
import roofLeakCausesDiagram from "@/public/images/roof-leak-causes-flat-roof-waterproofing-south-africa.webp";

/** Stable public URLs for Open Graph, blog rewrites and JSON data. WebP only. */
export const IMAGE_PATHS = {
  worcesterWesternCapeBitumenEarthDamLining15000m2:
    "/images/bitumen-earth-dam-lining-worcester-15000m2.webp",
  worcesterWesternCapeBitumenEarthDamLining15000m22:
    "/images/worcester-western-cape-bitumen-earth-dam-lining-15000m2-2.webp",
  worcesterWesternCapeBitumenEarthDamLining15000m23:
    "/images/worcester-western-cape-bitumen-earth-dam-lining-15000m2-3.webp",
  worcesterWesternCapeBitumenEarthDamLining15000m24:
    "/images/worcester-western-cape-bitumen-earth-dam-lining-15000m2-4.webp",
  bitumenEarthDamWaterproofing: "/images/bitumen-earth-dam-waterproofing.webp",
  bitumenEarthDamWaterproofing2: "/images/bitumen-earth-dam-waterproofing-2.webp",
  bitumenTorchOnWaterproofingDamtech:
    "/images/bitumen-torch-on-waterproofing-damtech.webp",
  bitumenWaterproofingBefore: "/images/bitumen-waterproofing-before.webp",
  damLiningMaintenanceInspection1:
    "/images/dam-lining-maintenance-inspection-1.webp",
  damLiningRepairMaintenance2: "/images/dam-lining-repair-maintenance-2.webp",
  leakingDamRepairAssessment3: "/images/leaking-dam-repair-assessment-3.webp",
  damtechWaterStorageHero:
    "/images/damtech-dam-liners-water-storage-solutions.webp",
  damtechLogo: "/images/damtech-logo.svg",
  grabouwHdpeDamLiningAfter: "/images/grabouw-hdpe-dam-lining-after.webp",
  hartswaterHdpeDamLiningProject:
    "/images/hartswater-hdpe-dam-lining-project.webp",
  hdpeDamLinerInstallationLimpopo:
    "/images/hdpe-dam-liner-installation-limpopo.webp",
  villiersdorpWesternCapeHdpeDamLining8230m2:
    "/images/hdpe-dam-lining-villiersdorp-western-cape-8230m2.webp",
  villiersdorpWesternCapeHdpeDamLining8230m22:
    "/images/villiersdorp-western-cape-hdpe-dam-lining-8230m2-2.webp",
  tulbaghWesternCapeSteelWaterTankProject:
    "/images/corrugated-steel-water-tank-tulbagh-western-cape.webp",
  westernCapeSteelReservoir12m:
    "/images/western-cape-corrugated-steel-reservoir-12m-diameter-damtech.webp",
  westernCapeSteelReservoir12mCompleted:
    "/images/western-cape-corrugated-steel-reservoir-12m-completed-shade-net-cover.webp",
  westernCapeSteelReservoir12mWalls:
    "/images/western-cape-corrugated-steel-reservoir-12m-walls-installed.webp",
  westernCapeSteelReservoir12mBase:
    "/images/western-cape-corrugated-steel-reservoir-12m-prepared-sand-base.webp",
  barbertonHdpeDamLiningPecanFarm:
    "/images/barberton-mpumalanga-hdpe-dam-lining-pecan-nut-farm-1000m2.webp",
  metalRoofFlashing: "/images/metal-roof-waterproofing-flashing.webp",
  flatRoofWaterproofingMembrane: "/images/flat-roof-waterproofing-membrane.webp",
  risingDampCausesDiagram: "/images/rising-damp-causes-damp-walls-south-africa.webp",
  foundationLeakPointsDiagram: "/images/foundation-waterproofing-leak-points-diagram.webp",
  roofLeakCausesDiagram: "/images/roof-leak-causes-flat-roof-waterproofing-south-africa.webp",
  hdpeDamLiningAfterGeotextile: "/images/hdpe-dam-lining-after-geotextile.webp",
  hdpeDamLiningBeforeInstallation:
    "/images/hdpe-dam-lining-before-installation.webp",
  hdpeDamLiningEarthDam: "/images/hdpe-dam-lining-earth-dam.webp",
  hdpeDamLiningFieldInstallation:
    "/images/hdpe-dam-lining-field-installation.webp",
  hdpeLinedFarmReservoirCattle:
    "/images/hdpe-lined-farm-reservoir-cattle-south-africa.webp",
  torchOnConcreteDam15mMpumalanga:
    "/images/torch-on-bitumen-concrete-round-dam-15m-177m2-mpumalanga.webp",
  torchOnConcreteDam18mTzaneen:
    "/images/torch-on-bitumen-concrete-round-dam-18m-255m2-tzaneen.webp",
  westernCapeDamLiningHero:
    "/images/western-cape-dam-lining-reservoir-damtech.webp",
} as const;

export type ImagePath = (typeof IMAGE_PATHS)[keyof typeof IMAGE_PATHS];

export const IMAGE_ALTS: Record<ImagePath, string> = {
  [IMAGE_PATHS.worcesterWesternCapeBitumenEarthDamLining15000m2]:
    "Bitumen earth dam lining covering approximately 15,000 m² in Worcester, Western Cape",
  [IMAGE_PATHS.worcesterWesternCapeBitumenEarthDamLining15000m22]:
    "Bitumen earth dam lining installation on a large water storage basin in Worcester, Western Cape",
  [IMAGE_PATHS.worcesterWesternCapeBitumenEarthDamLining15000m23]:
    "Bitumen lining system applied to an earth dam water-retention project in Worcester, Western Cape",
  [IMAGE_PATHS.worcesterWesternCapeBitumenEarthDamLining15000m24]:
    "Completed bitumen earth dam lining work for improved water retention in Worcester, Western Cape",
  [IMAGE_PATHS.bitumenEarthDamWaterproofing]:
    "Bitumen torch-on waterproofing on an earth dam surface by Damtech",
  [IMAGE_PATHS.bitumenEarthDamWaterproofing2]:
    "Bitumen torch-on waterproofing applied to a water-retaining earth dam",
  [IMAGE_PATHS.bitumenTorchOnWaterproofingDamtech]:
    "Bitumen torch-on waterproofing system for leak prevention and long-term protection",
  [IMAGE_PATHS.bitumenWaterproofingBefore]:
    "Dam lining surface before maintenance inspection and waterproofing repair",
  [IMAGE_PATHS.damLiningMaintenanceInspection1]:
    "Dam lining maintenance inspection for leak assessment by Damtech",
  [IMAGE_PATHS.damLiningRepairMaintenance2]:
    "Dam lining repair and maintenance work for water retention",
  [IMAGE_PATHS.leakingDamRepairAssessment3]:
    "Leaking dam repair assessment and maintenance planning by Damtech",
  [IMAGE_PATHS.damtechWaterStorageHero]:
    "Damtech dam linings, steel water tanks and waterproofing solutions in South Africa",
  [IMAGE_PATHS.damtechLogo]: "Damtech logo — water droplet mark",
  [IMAGE_PATHS.grabouwHdpeDamLiningAfter]:
    "HDPE dam liner installed on a farm dam in Grabouw, Western Cape",
  [IMAGE_PATHS.hartswaterHdpeDamLiningProject]:
    "HDPE dam lining project completed by Damtech in Centurion, Gauteng",
  [IMAGE_PATHS.hdpeDamLinerInstallationLimpopo]:
    // TODO(business-confirm): supply page-specific photos — keep generic alt while this asset remains shared.
    "HDPE dam liner installation on a South African farm dam",
  [IMAGE_PATHS.villiersdorpWesternCapeHdpeDamLining8230m2]:
    "HDPE dam lining covering approximately 8,230 m² in Villiersdorp, Western Cape",
  [IMAGE_PATHS.villiersdorpWesternCapeHdpeDamLining8230m22]:
    "HDPE dam lining field installation for a large water storage application in Villiersdorp, Western Cape",
  [IMAGE_PATHS.tulbaghWesternCapeSteelWaterTankProject]:
    "Corrugated steel water tank installed in Tulbagh, Western Cape",
  [IMAGE_PATHS.westernCapeSteelReservoir12m]:
    "12 m diameter corrugated galvanised steel water reservoir, 2.29 m high, installed by Damtech on a farm in the Western Cape mountains",
  [IMAGE_PATHS.westernCapeSteelReservoir12mCompleted]:
    "Completed 12 m × 2.29 m corrugated galvanised steel water reservoir with a black shade-net roof cover and connected pipework, installed by Damtech below the mountains in the Western Cape",
  [IMAGE_PATHS.westernCapeSteelReservoir12mWalls]:
    "Galvanised corrugated steel reservoir walls and uprights of a 12 m Damtech reservoir standing on its prepared base in the Western Cape",
  [IMAGE_PATHS.westernCapeSteelReservoir12mBase]:
    "Levelled sand base inside the first ring of a 12 m corrugated steel reservoir in the Western Cape, with the reservoir liner ready to be laid",
  [IMAGE_PATHS.barbertonHdpeDamLiningPecanFarm]:
    "1 mm HDPE dam lining of about 1,000 m² holding water at a pecan nut farm near Barberton, Mpumalanga",
  // Representative roof photo supplied by the owner (Oct 2026); not a specific Damtech job or location.
  // Explanatory diagrams supplied by the owner (Oct 2026); illustrations, not project photos.
  [IMAGE_PATHS.risingDampCausesDiagram]:
    "Diagram of the common causes of rising damp and damp walls in South African homes: failed or bridged damp-proof course, soil above the DPC, poor drainage, cracked plaster and leaking window sills, with peeling paint, mould and efflorescence inside",
  [IMAGE_PATHS.foundationLeakPointsDiagram]:
    "Diagram of common foundation leak points: failed waterproofing membrane, cracks in walls and floor slab, mortar joints, pipe penetrations, the floor-to-wall joint and water pressure from wet soil",
  [IMAGE_PATHS.roofLeakCausesDiagram]:
    "Diagram of common flat roof leak causes in South African homes: cracked waterproofing membrane, failed lap joints and flashings, ponding water, blocked outlets, parapet wall cracks and unsealed pipe penetrations, with ceiling damp stains and mould inside",
  [IMAGE_PATHS.metalRoofFlashing]:
    "Grey ribbed metal roof with flashing around a raised water tank platform",
  [IMAGE_PATHS.flatRoofWaterproofingMembrane]:
    "Flat concrete roof waterproofed with overlapping reflective bitumen membrane sheets and a sealed parapet wall upstand",
  [IMAGE_PATHS.hdpeDamLiningAfterGeotextile]:
    "HDPE dam lining after installation with geotextile protection on site",
  [IMAGE_PATHS.hdpeDamLiningBeforeInstallation]:
    "Earth dam basin prepared before HDPE dam lining installation",
  [IMAGE_PATHS.hdpeDamLiningEarthDam]:
    "HDPE dam lining installation for earth dams and water storage applications",
  [IMAGE_PATHS.hdpeDamLiningFieldInstallation]:
    "HDPE dam lining field installation for long-term water storage and leak prevention",
  [IMAGE_PATHS.hdpeLinedFarmReservoirCattle]:
    "Cattle beside an HDPE-lined farm reservoir in South Africa",
  [IMAGE_PATHS.torchOnConcreteDam15mMpumalanga]:
    "Torch-on bitumen waterproofing on a 15 m diameter concrete dam in Mpumalanga",
  [IMAGE_PATHS.torchOnConcreteDam18mTzaneen]:
    "Torch-on bitumen waterproofing on an 18 m diameter concrete dam",
  [IMAGE_PATHS.westernCapeDamLiningHero]:
    "Dam lining reservoir installation in the Western Cape by Damtech",
};

export const DEFAULT_OG_IMAGE = IMAGE_PATHS.hdpeDamLiningFieldInstallation;
export const DEFAULT_OG_IMAGE_ALT =
  IMAGE_ALTS[IMAGE_PATHS.hdpeDamLiningFieldInstallation];

export type SiteImage = {
  image: StaticImageData;
  alt: string;
  path: ImagePath;
  caption?: string;
};

function siteImage(
  image: StaticImageData,
  path: ImagePath,
  alt: string,
  caption?: string,
): SiteImage {
  return { image, path, alt, caption };
}

/** Static image data for homepage project cards (keyed by project slug). */
export const FEATURED_PROJECT_IMAGES = {
  "stellenbosch-hdpe-dam-liner": hdpeDamLiningFieldInstallation,
  "grabouw-hdpe-farm-dam": grabouwHdpeDamLiningAfter,
  "hoedspruit-bitumen-dam-lining": bitumenEarthDamWaterproofing,
  "worcester-bitumen-earth-dam-lining":
    worcesterWesternCapeBitumenEarthDamLining15000m2,
  "villiersdorp-hdpe-dam-lining": villiersdorpWesternCapeHdpeDamLining8230m2,
  "tulbagh-steel-water-tank": tulbaghWesternCapeSteelWaterTankProject,
  "western-cape-steel-reservoir-12m": westernCapeSteelReservoir12mCompleted,
  "barberton-pecan-farm-hdpe-dam-lining": barbertonHdpeDamLiningPecanFarm,
  "north-west-game-lodge-hdpe-dam-lining": hdpeDamLiningEarthDam,
  "centurion-hdpe-dam-liner": hartswaterHdpeDamLiningProject,
  "tzaneen-torch-on-bitumen-concrete-dam-18m": torchOnConcreteDam18mTzaneen,
} as const;

/** Central registry for static page images (SEO filenames + alt text). */
export const SITE_IMAGES = {
  homeHero: siteImage(
    westernCapeDamLiningHero,
    IMAGE_PATHS.westernCapeDamLiningHero,
    IMAGE_ALTS[IMAGE_PATHS.westernCapeDamLiningHero],
  ),
  /** Full-bleed homepage hero: crew lining an earth dam (4032 px original). */
  homeHeroInstall: siteImage(
    hdpeDamLiningEarthDam,
    IMAGE_PATHS.hdpeDamLiningEarthDam,
    "Damtech crew installing an HDPE dam lining in a large earth dam basin",
  ),
  villiersdorpLining: siteImage(
    villiersdorpWesternCapeHdpeDamLining8230m2,
    IMAGE_PATHS.villiersdorpWesternCapeHdpeDamLining8230m2,
    IMAGE_ALTS[IMAGE_PATHS.villiersdorpWesternCapeHdpeDamLining8230m2],
  ),
  worcesterLining: siteImage(
    worcesterWesternCapeBitumenEarthDamLining15000m2,
    IMAGE_PATHS.worcesterWesternCapeBitumenEarthDamLining15000m2,
    IMAGE_ALTS[IMAGE_PATHS.worcesterWesternCapeBitumenEarthDamLining15000m2],
  ),
  torchOnConcreteDam: siteImage(
    torchOnConcreteDam18mTzaneen,
    IMAGE_PATHS.torchOnConcreteDam18mTzaneen,
    IMAGE_ALTS[IMAGE_PATHS.torchOnConcreteDam18mTzaneen],
  ),
  homeDamLiner: siteImage(
    hdpeDamLiningFieldInstallation,
    IMAGE_PATHS.hdpeDamLiningFieldInstallation,
    "Damtech team installing HDPE dam lining for earth dam waterproofing in South Africa",
    "Earth dam linings, steel tanks and waterproofing — installed nationwide.",
  ),
  damLiners: siteImage(
    hdpeDamLiningEarthDam,
    IMAGE_PATHS.hdpeDamLiningEarthDam,
    "HDPE dam lining installation for water storage by Damtech",
    "Dam lining solutions for earth dams, reservoirs and water storage applications.",
  ),
  maintenance: siteImage(
    damLiningMaintenanceInspection1,
    IMAGE_PATHS.damLiningMaintenanceInspection1,
    IMAGE_ALTS[IMAGE_PATHS.damLiningMaintenanceInspection1],
    "Maintenance inspection used to assess possible dam lining damage before repair planning.",
  ),
  maintenanceRepair: siteImage(
    damLiningRepairMaintenance2,
    IMAGE_PATHS.damLiningRepairMaintenance2,
    IMAGE_ALTS[IMAGE_PATHS.damLiningRepairMaintenance2],
    "Maintenance work on a dam lining system before repair.",
  ),
  maintenanceAssessment: siteImage(
    leakingDamRepairAssessment3,
    IMAGE_PATHS.leakingDamRepairAssessment3,
    IMAGE_ALTS[IMAGE_PATHS.leakingDamRepairAssessment3],
    "Leak assessment and maintenance planning for a water storage structure.",
  ),
  damRepair: siteImage(
    damLiningMaintenanceInspection1,
    IMAGE_PATHS.damLiningMaintenanceInspection1,
    "Dam lining maintenance inspection for leak assessment by Damtech",
    "Maintenance inspection used to assess possible dam lining damage before repair planning.",
  ),
  contact: siteImage(
    hdpeDamLiningFieldInstallation,
    IMAGE_PATHS.hdpeDamLiningFieldInstallation,
    "HDPE dam lining installation for water storage by Damtech in South Africa",
    "Dam linings, steel tanks and waterproofing — quoted nationwide.",
  ),
  about: siteImage(
    hdpeDamLiningFieldInstallation,
    IMAGE_PATHS.hdpeDamLiningFieldInstallation,
    "Damtech dam lining field installation for water storage projects in South Africa",
    "Practical dam linings, waterproofing and water storage solutions.",
  ),
  bitumen: siteImage(
    bitumenTorchOnWaterproofingDamtech,
    IMAGE_PATHS.bitumenTorchOnWaterproofingDamtech,
    "Torch-on bitumen waterproofing for a concrete water-retaining structure",
    "Waterproofing systems for concrete dams, reservoirs and water-retaining structures.",
  ),
  bitumenBefore: siteImage(
    bitumenWaterproofingBefore,
    IMAGE_PATHS.bitumenWaterproofingBefore,
    "Dam lining surface before maintenance inspection and waterproofing repair",
    "Before waterproofing repair",
  ),
  bitumenAfter: siteImage(
    bitumenEarthDamWaterproofing2,
    IMAGE_PATHS.bitumenEarthDamWaterproofing2,
    "Completed bitumen torch-on waterproofing repair after Damtech installation",
    "After bitumen torch-on waterproofing",
  ),
  risingDampCauses: siteImage(
    risingDampCausesDiagram,
    IMAGE_PATHS.risingDampCausesDiagram,
    IMAGE_ALTS[IMAGE_PATHS.risingDampCausesDiagram],
  ),
  foundationLeakPoints: siteImage(
    foundationLeakPointsDiagram,
    IMAGE_PATHS.foundationLeakPointsDiagram,
    IMAGE_ALTS[IMAGE_PATHS.foundationLeakPointsDiagram],
  ),
  roofLeakCauses: siteImage(
    roofLeakCausesDiagram,
    IMAGE_PATHS.roofLeakCausesDiagram,
    IMAGE_ALTS[IMAGE_PATHS.roofLeakCausesDiagram],
  ),
  metalRoofFlashing: siteImage(
    metalRoofFlashing,
    IMAGE_PATHS.metalRoofFlashing,
    IMAGE_ALTS[IMAGE_PATHS.metalRoofFlashing],
  ),
  flatRoofWaterproofing: siteImage(
    flatRoofWaterproofingMembrane,
    IMAGE_PATHS.flatRoofWaterproofingMembrane,
    IMAGE_ALTS[IMAGE_PATHS.flatRoofWaterproofingMembrane],
  ),
  /** Home page Steel Reservoirs card and closing banner (owner photo, Oct 2026). */
  steelReservoirHome: siteImage(
    westernCapeSteelReservoir12m,
    IMAGE_PATHS.westernCapeSteelReservoir12m,
    "12 m corrugated galvanised steel water reservoir installed by Damtech in the Western Cape",
    "Corrugated steel reservoirs for farms, estates and commercial water storage.",
  ),
  /** Home page services card: the fully installed reservoir (owner photo, Oct 2026). */
  steelReservoirServicesCard: siteImage(
    westernCapeSteelReservoir12mCompleted,
    IMAGE_PATHS.westernCapeSteelReservoir12mCompleted,
    "Fully installed 12 m corrugated galvanised steel water reservoir with shade-net roof cover, built by Damtech in the Western Cape",
    "Corrugated steel reservoirs for farms, estates and commercial water storage.",
  ),
  westernCapeSteelReservoir12mWalls: siteImage(
    westernCapeSteelReservoir12mWalls,
    IMAGE_PATHS.westernCapeSteelReservoir12mWalls,
    IMAGE_ALTS[IMAGE_PATHS.westernCapeSteelReservoir12mWalls],
  ),
  westernCapeSteelReservoir12mBase: siteImage(
    westernCapeSteelReservoir12mBase,
    IMAGE_PATHS.westernCapeSteelReservoir12mBase,
    IMAGE_ALTS[IMAGE_PATHS.westernCapeSteelReservoir12mBase],
  ),
  steelTank: siteImage(
    tulbaghWesternCapeSteelWaterTankProject,
    IMAGE_PATHS.tulbaghWesternCapeSteelWaterTankProject,
    "Corrugated steel water tank for farm and commercial water storage",
    "Corrugated steel water tanks for practical above-ground water storage.",
  ),
  reservoir: siteImage(
    hdpeDamLiningAfterGeotextile,
    IMAGE_PATHS.hdpeDamLiningAfterGeotextile,
    "Reservoir lining project for water storage protection by Damtech",
    "Lined reservoirs for farms, mines and commercial properties.",
  ),
} as const satisfies Record<string, SiteImage>;

/** Blog image URL rewrites (WordPress → local WebP). */
export const BLOG_IMAGE_REWRITES: Record<string, { src: ImagePath; alt: string }> =
  {
    "https://dam-tech.co.za/wp-content/uploads/2024/09/IMG-20191205-WA0002.jpg":
      {
        src: IMAGE_PATHS.hdpeDamLiningFieldInstallation,
        alt: IMAGE_ALTS[IMAGE_PATHS.hdpeDamLiningFieldInstallation],
      },
    "https://dam-tech.co.za/wp-content/uploads/2024/09/IMG-20191205-WA0002-1024x576.jpg":
      {
        src: IMAGE_PATHS.hdpeDamLiningFieldInstallation,
        alt: IMAGE_ALTS[IMAGE_PATHS.hdpeDamLiningFieldInstallation],
      },
    "https://dam-tech.co.za/wp-content/uploads/2025/11/Bonsmara-Cattle-next-to-HDPE-Lined-Dam.png":
      {
        src: IMAGE_PATHS.hdpeLinedFarmReservoirCattle,
        alt: IMAGE_ALTS[IMAGE_PATHS.hdpeLinedFarmReservoirCattle],
      },
    "https://dam-tech.co.za/wp-content/uploads/2025/11/Corrugated-Steel-Reservoir-Maintenance.png":
      {
        src: IMAGE_PATHS.tulbaghWesternCapeSteelWaterTankProject,
        alt: IMAGE_ALTS[IMAGE_PATHS.tulbaghWesternCapeSteelWaterTankProject],
      },
  };

export function altForImagePath(path: string): string {
  return IMAGE_ALTS[path as ImagePath] ?? "";
}
