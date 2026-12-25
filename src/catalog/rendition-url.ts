/** Where Renditions are public. The content security policy in `vercel.json` allows pictures only from here. */
export const RENDITION_CONTAINER = 'https://reactblob1.blob.core.windows.net/photos/'

export const renditionUrl = (file: string) => RENDITION_CONTAINER + file
