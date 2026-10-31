export type StoryAudioGenerationOptions = {
  voice: string;
  rate: string;
};

export const DEFAULT_STORY_AUDIO_OPTIONS: StoryAudioGenerationOptions = {
  voice: "zh-CN-XiaoxiaoNeural",
  rate: "+0%",
};

export function StoryAudioOptionsControl({
  value,
  onChange,
}: {
  value: StoryAudioGenerationOptions;
  onChange: (value: StoryAudioGenerationOptions) => void;
}) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
        Voice
        <select
          value={value.voice}
          onChange={(event) =>
            onChange({ ...value, voice: event.target.value })
          }
          className="admin-input py-2 text-foreground [color-scheme:light] dark:[color-scheme:dark]"
        >
          <option value="zh-CN-XiaoxiaoNeural">Xiaoxiao · Female</option>
          <option value="zh-CN-YunxiNeural">Yunxi · Male</option>
        </select>
      </label>
      <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
        Speech speed
        <select
          value={value.rate}
          onChange={(event) => onChange({ ...value, rate: event.target.value })}
          className="admin-input py-2 text-foreground [color-scheme:light] dark:[color-scheme:dark]"
        >
          <option value="-10%">A little slower</option>
          <option value="+0%">Normal</option>
          <option value="+10%">A little faster</option>
        </select>
      </label>
    </div>
  );
}
