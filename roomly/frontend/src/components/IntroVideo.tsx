import React, { useEffect, useRef, useState } from 'react';
import { Dimensions, StyleSheet, TouchableWithoutFeedback, View } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Colors } from '../constants/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const source = require('../../assets/videos/intro.mp4');

function calcHeight(trackWidth: number, trackHeight: number) {
    return (trackHeight / trackWidth) * SCREEN_WIDTH;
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
        const existing = player.videoTrack;
        if (existing && existing.width > 0) {
            setVideoHeight(calcHeight(existing.width, existing.height));
        }

        const trackSub = player.addListener('videoTrackChange', ({ videoTrack }) => {
            if (videoTrack && videoTrack.width > 0) {
                setVideoHeight(calcHeight(videoTrack.width, videoTrack.height));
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
