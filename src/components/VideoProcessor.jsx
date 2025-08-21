import React, { useState, useRef, useEffect } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import { Play, Pause, SkipBack, SkipForward, Film } from 'lucide-react';
import { Button } from './ui/button';
import { Slider } from './ui/slider';
import { Label } from './ui/label';

const VideoProcessor = ({ videoFile, onFrameExtracted, onError }) => {
  const [ffmpeg, setFFmpeg] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [videoUrl, setVideoUrl] = useState(null);
  const videoRef = useRef(null);

  useEffect(() => {
    const loadFFmpeg = async () => {
      try {
        setIsLoading(true);
        const ffmpegInstance = new FFmpeg();
        
        const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd';
        await ffmpegInstance.load({
          coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
          wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
        });
        
        setFFmpeg(ffmpegInstance);
      } catch (error) {
        console.error('Failed to load FFmpeg:', error);
        onError?.('Failed to load video processing library');
      } finally {
        setIsLoading(false);
      }
    };

    loadFFmpeg();
  }, [onError]);

  useEffect(() => {
    if (videoFile) {
      const url = URL.createObjectURL(videoFile);
      setVideoUrl(url);
      
      return () => {
        URL.revokeObjectURL(url);
      };
    }
  }, [videoFile]);

  const handleVideoLoad = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
    }
  };

  const handlePlayPause = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleSeek = (value) => {
    const [newTime] = value;
    if (videoRef.current) {
      videoRef.current.currentTime = newTime;
      setCurrentTime(newTime);
    }
  };

  const skipTime = (seconds) => {
    if (videoRef.current) {
      const newTime = Math.max(0, Math.min(duration, currentTime + seconds));
      videoRef.current.currentTime = newTime;
      setCurrentTime(newTime);
    }
  };

  const extractCurrentFrame = async () => {
    if (!ffmpeg || !videoFile) return;

    try {
      setIsLoading(true);
      
      // Write video file to FFmpeg filesystem
      const videoData = new Uint8Array(await videoFile.arrayBuffer());
      await ffmpeg.writeFile('input.mp4', videoData);
      
      // Extract frame at current time
      const timeString = formatTime(currentTime);
      await ffmpeg.exec([
        '-i', 'input.mp4',
        '-ss', timeString,
        '-vframes', '1',
        '-f', 'image2',
        'frame.jpg'
      ]);
      
      // Read the extracted frame
      const frameData = await ffmpeg.readFile('frame.jpg');
      const frameBlob = new Blob([frameData.buffer], { type: 'image/jpeg' });
      const frameUrl = URL.createObjectURL(frameBlob);
      
      onFrameExtracted?.(frameUrl);
      
      // Clean up FFmpeg filesystem
      await ffmpeg.deleteFile('input.mp4');
      await ffmpeg.deleteFile('frame.jpg');
      
    } catch (error) {
      console.error('Error extracting frame:', error);
      onError?.('Failed to extract video frame');
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 1000);
    
    if (hours > 0) {
      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
    }
    return `${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
  };

  const formatDisplayTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  if (!videoFile) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="relative bg-black rounded-lg overflow-hidden">
        <video
          ref={videoRef}
          src={videoUrl}
          className="w-full h-64 object-contain"
          onLoadedMetadata={handleVideoLoad}
          onTimeUpdate={handleTimeUpdate}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
        />
        
        {isLoading && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <div className="text-white text-sm">Processing...</div>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Button
            onClick={() => skipTime(-10)}
            size="sm"
            variant="outline"
          >
            <SkipBack className="w-4 h-4" />
          </Button>
          
          <Button
            onClick={handlePlayPause}
            size="sm"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </Button>
          
          <Button
            onClick={() => skipTime(10)}
            size="sm"
            variant="outline"
          >
            <SkipForward className="w-4 h-4" />
          </Button>

          <div className="text-sm text-muted-foreground ml-2">
            {formatDisplayTime(currentTime)} / {formatDisplayTime(duration)}
          </div>
        </div>

        <div>
          <Label className="text-sm font-medium mb-2 block">Video Timeline</Label>
          <Slider
            value={[currentTime]}
            onValueChange={handleSeek}
            min={0}
            max={duration || 1}
            step={0.1}
            className="w-full"
          />
        </div>

        <Button
          onClick={extractCurrentFrame}
          disabled={isLoading || !ffmpeg}
          className="w-full flex items-center gap-2"
        >
          <Film className="w-4 h-4" />
          Extract Current Frame
        </Button>
      </div>
    </div>
  );
};

export default VideoProcessor;

