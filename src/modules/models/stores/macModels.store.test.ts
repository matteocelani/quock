import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

describe("the download sheets", () => {
  it("keeps what is typed in one window while the other opens, types and closes", () => {
    const { openDownload, editDownloadName, setDownloadName, closeDownload } = useMacModelsStore.getState();
    openDownload("main");
    setDownloadName("qwen3", "main");
    editDownloadName("gema4", "gema4:latest", "models");
    setDownloadName("gemma4", "models");
    closeDownload("models");
    const { main, models } = useMacModelsStore.getState().downloads;
    expect(main).toEqual({ isOpen: true, name: "qwen3", replacedPull: null });
    expect(models).toEqual({ isOpen: false, name: "gemma4", replacedPull: "gema4:latest" });
    openDownload("models");
    expect(useMacModelsStore.getState().downloads.models).toEqual({ isOpen: true, name: "", replacedPull: null });
  });
});
