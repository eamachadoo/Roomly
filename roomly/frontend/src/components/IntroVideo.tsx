import React, { useEffect, useRef, useState } from 'react';
import { Dimensions, StyleSheet, TouchableWithoutFeedback, View } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Colors } from '../constants/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const source = require('../../assets/videos/intro.mp4');

type VideoTrackWithSize = {
    width?: number;
    height?: number;
};

function calcHeight(trackWidth: number, trackHeight: number) {
    return (trackHeight / trackWidth) * SCREEN_WIDTH;
}

function getTrackHeight(track: unknown): number | null {
    const sizedTrack = track as VideoTrackWithSize | null;
    if (!sizedTrack?.width || !sizedTrack.height) return null;
    return calcHeight(sizedTrack.width, sizedTrack.height);
}

export default function IntroVideo({ onFinish }: { onFinish: () => void }) {
    const [videoHeight, setVideoHeight] = useState(SCREEN_WIDTH);
    const finished = useRef(false);

    const player = useVideoPlayer(source, p => {
        p.loop = false;
        p.timeUpdateEventInterval = 0.25;
        p.play();
    });

    useEffect(() => {
        const existingHeight = getTrackHeight(player.videoTrack);
        if (existingHeight) {
            setVideoHeight(existingHeight);
        }

        const trackSub = player.addListener('videoTrackChange', ({ videoTrack }) => {
            const nextHeight = getTrackHeight(videoTrack);
            if (nextHeight) {
                setVideoHeight(nextHeight);
            }
        });
        const timeSub = player.addListener('timeUpdate', ({ currentTime }) => {
            const duration = player.duration;
            if (!finished.current && duration > 0 && currentTime >= duration - 3) {
                finished.current = true;
                onFinish();
            }
        });
        return () => {
            trackSub.remove();
            timeSub.remove();
        };
    }, [player, onFinish]);

    return (
        <TouchableWithoutFeedback onPress={() => { finished.current = true; onFinish(); }}>
            <View style={styles.container}>
                <VideoView
                    player={player}
                    style={{ width: SCREEN_WIDTH, height: videoHeight }}
                    contentFit="cover"
                    nativeControls={false}
                />
            </View>
        </TouchableWithoutFeedback>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.background_light,
        justifyContent: 'center',
        alignItems: 'center',
    },
});
