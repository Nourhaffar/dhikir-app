import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect } from 'react-native-svg';

export interface KhatamStarIconProps {
  size?: number;
  color: string;
}

/**
 * Small 8-pointed Rub el Hizb (Khatam) geometric star icon.
 */
export const KhatamStarIcon = memo(function KhatamStarIcon({
  size = 14,
  color,
}: KhatamStarIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="5"
        y="5"
        width="14"
        height="14"
        rx="0.5"
        stroke={color}
        strokeWidth="1.75"
      />
      <Rect
        x="5"
        y="5"
        width="14"
        height="14"
        rx="0.5"
        stroke={color}
        strokeWidth="1.75"
        transform="rotate(45 12 12)"
      />
      <Circle cx="12" cy="12" r="2.1" fill={color} />
    </Svg>
  );
});

export interface IslamicRosetteWatermarkProps {
  size?: number;
  primaryColor: string;
  goldColor: string;
  opacity?: number;
}

/**
 * Subtle geometric Islamic rosette (8-pointed Khatam lattice) rendered
 * as a low-contrast manuscript watermark behind the featured dhikr text.
 */
export const IslamicRosetteWatermark = memo(function IslamicRosetteWatermark({
  size = 176,
  primaryColor,
  goldColor,
  opacity = 0.09,
}: IslamicRosetteWatermarkProps) {
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.watermarkWrap, { opacity }]}
    >
      <Svg width={size} height={size} viewBox="0 0 200 200" fill="none">
        {/* Outer concentric manuscript rings */}
        <Circle
          cx="100"
          cy="100"
          r="92"
          stroke={goldColor}
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        <Circle
          cx="100"
          cy="100"
          r="84"
          stroke={primaryColor}
          strokeWidth="1"
        />

        {/* Primary 8-pointed Khatam star (two overlapping squares) */}
        <Rect
          x="40"
          y="40"
          width="120"
          height="120"
          stroke={goldColor}
          strokeWidth="1.25"
        />
        <Rect
          x="40"
          y="40"
          width="120"
          height="120"
          stroke={goldColor}
          strokeWidth="1.25"
          transform="rotate(45 100 100)"
        />

        {/* Secondary inner geometric star rotated 22.5 degrees */}
        <G transform="rotate(22.5 100 100)">
          <Rect
            x="56"
            y="56"
            width="88"
            height="88"
            stroke={primaryColor}
            strokeWidth="1"
          />
          <Rect
            x="56"
            y="56"
            width="88"
            height="88"
            stroke={primaryColor}
            strokeWidth="1"
            transform="rotate(45 100 100)"
          />
        </G>

        {/* Central octagon & medallion */}
        <Circle
          cx="100"
          cy="100"
          r="34"
          stroke={goldColor}
          strokeWidth="1.1"
        />
        <Polygon
          points="100,72 108,92 128,100 108,108 100,128 92,108 72,100 92,92"
          stroke={primaryColor}
          strokeWidth="1.1"
        />
        <Circle cx="100" cy="100" r="6" stroke={goldColor} strokeWidth="1.1" />
      </Svg>
    </View>
  );
});

export interface IslamicCornerOrnamentsProps {
  color: string;
  opacity?: number;
}

/**
 * Four symmetrical Islamic geometric corner filigree brackets framing a card
 * or sanctuary container like an illuminated manuscript border.
 */
export const IslamicCornerOrnaments = memo(function IslamicCornerOrnaments({
  color,
  opacity = 0.48,
}: IslamicCornerOrnamentsProps) {
  const renderCorner = (rotation: number) => (
    <Svg
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      style={{ transform: [{ rotate: `${rotation}deg` }] }}
    >
      <Path
        d="M2 16V4C2 2.895 2.895 2 4 2H16"
        stroke={color}
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <Path
        d="M5.5 11.5V6.5C5.5 5.948 5.948 5.5 6.5 5.5H11.5"
        stroke={color}
        strokeWidth="1"
        strokeLinecap="round"
      />
      <Polygon points="8.5,8.5 10.5,7.5 9.5,9.5" fill={color} />
    </Svg>
  );

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { opacity }]}
    >
      <View style={[styles.corner, styles.cornerTopLeft]}>
        {renderCorner(0)}
      </View>
      <View style={[styles.corner, styles.cornerTopRight]}>
        {renderCorner(90)}
      </View>
      <View style={[styles.corner, styles.cornerBottomRight]}>
        {renderCorner(180)}
      </View>
      <View style={[styles.corner, styles.cornerBottomLeft]}>
        {renderCorner(270)}
      </View>
    </View>
  );
});

export interface IslamicOrnamentalDividerProps {
  goldColor: string;
  accentColor: string;
}

/**
 * Symmetrical Islamic manuscript divider with tapered gold hairlines and a
 * central 8-pointed star medallion.
 */
export const IslamicOrnamentalDivider = memo(function IslamicOrnamentalDivider({
  goldColor,
  accentColor,
}: IslamicOrnamentalDividerProps) {
  return (
    <View style={styles.dividerRow} pointerEvents="none">
      <View style={[styles.dividerLine, { backgroundColor: goldColor }]} />
      <Svg width={44} height={14} viewBox="0 0 44 14" fill="none">
        <Line
          x1="2"
          y1="7"
          x2="10"
          y2="7"
          stroke={goldColor}
          strokeWidth="1"
          strokeOpacity="0.6"
        />
        <Polygon points="13,7 15,5 17,7 15,9" fill={goldColor} />
        <Rect
          x="19.2"
          y="4.2"
          width="5.6"
          height="5.6"
          stroke={accentColor}
          strokeWidth="1.15"
        />
        <Rect
          x="19.2"
          y="4.2"
          width="5.6"
          height="5.6"
          stroke={goldColor}
          strokeWidth="1.15"
          transform="rotate(45 22 7)"
        />
        <Polygon points="27,7 29,5 31,7 29,9" fill={goldColor} />
        <Line
          x1="34"
          y1="7"
          x2="42"
          y2="7"
          stroke={goldColor}
          strokeWidth="1"
          strokeOpacity="0.6"
        />
      </Svg>
      <View style={[styles.dividerLine, { backgroundColor: goldColor }]} />
    </View>
  );
});

export interface CategoryStarWatermarkProps {
  color: string;
  opacity?: number;
  size?: number;
}

/**
 * Subtle 8-pointed Rub el Hizb geometric watermark anchored at the bottom-left
 * corner of Azkar category cards.
 */
export const CategoryStarWatermark = memo(function CategoryStarWatermark({
  color,
  opacity = 0.08,
  size = 96,
}: CategoryStarWatermarkProps) {
  return (
    <View
      pointerEvents="none"
      style={[styles.categoryWatermarkWrap, { opacity }]}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
        <Rect
          x="22"
          y="22"
          width="56"
          height="56"
          rx="4"
          stroke={color}
          strokeWidth="2"
        />
        <Rect
          x="22"
          y="22"
          width="56"
          height="56"
          rx="4"
          transform="rotate(45 50 50)"
          stroke={color}
          strokeWidth="2"
        />
        <Circle cx="50" cy="50" r="14" stroke={color} strokeWidth="1.5" />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  watermarkWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryWatermarkWrap: {
    position: 'absolute',
    left: -16,
    bottom: -16,
  },
  corner: {
    position: 'absolute',
  },
  cornerTopLeft: {
    top: 8,
    left: 8,
  },
  cornerTopRight: {
    top: 8,
    right: 8,
  },
  cornerBottomRight: {
    bottom: 8,
    right: 8,
  },
  cornerBottomLeft: {
    bottom: 8,
    left: 8,
  },
  dividerRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    opacity: 0.28,
  },
});
