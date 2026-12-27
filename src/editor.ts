import { categories, type Table } from './model'
export type Field = { key: string; label: string; type?: 'text' | 'area' | 'date' | 'select' | 'boolean' | 'number' | 'url' | 'media' | 'image'; options?: string[]; required?: boolean }
export const visibility: Field = { key: 'visibility', label: 'Visibility', type: 'select', options: ['private','public'] }
const status: Field = { key: 'status', label: 'Publication status', type: 'select', options: ['draft','published','archived'] }
const category: Field = { key: 'category', label: 'Category', type: 'select', options: [...categories] }
const title: Field = { key: 'title', label: 'Title', required: true }
const date: Field = { key: 'publication_date', label: 'Publication date', type: 'date' }
export const editors: Record<Table, { label: string; singular: string; fields: Field[]; defaults: Record<string, unknown> }> = {
  research_papers: {
    label: 'Research', singular: 'research paper',
    fields: [title, {key:'subtitle',label:'Subtitle'}, {key:'abstract',label:'Abstract',type:'area'}, {key:'description',label:'Description',type:'area'}, category, {key:'author',label:'Author'}, date, status, visibility, {key:'file_id',label:'Document',type:'media'}, {key:'external_url',label:'External reference URL',type:'url'}, {key:'featured',label:'Feature on home',type:'boolean'}],
    defaults: { title:'',subtitle:'',abstract:'',description:'',category:'Research',author:'',publication_date:null,status:'draft',visibility:'private',file_id:null,external_url:'',featured:false }
  },
  books: {
    label: 'Books', singular: 'book',
    fields: [title, {key:'author',label:'Author'}, category, {key:'cover_id',label:'Cover image',type:'image'}, {key:'reading_status',label:'Reading status',type:'select',options:['planned','reading','completed']}, {key:'date_started',label:'Date started',type:'date'}, {key:'date_completed',label:'Date completed',type:'date'}, {key:'notes',label:'Personal notes',type:'area'}, {key:'rating',label:'Rating (0–5)',type:'number'}, visibility],
    defaults: { title:'',author:'',category:'Literature',cover_id:null,reading_status:'planned',date_started:null,date_completed:null,notes:'',rating:null,visibility:'private' }
  },
  essays: {
    label: 'Essays', singular: 'essay',
    fields: [title, {key:'subtitle',label:'Subtitle'}, {key:'content',label:'Main content',type:'area'}, category, {key:'cover_id',label:'Cover image',type:'image'}, date, status, visibility],
    defaults: { title:'',subtitle:'',content:'',category:'Literature',cover_id:null,publication_date:null,status:'draft',visibility:'private' }
  },
  timeline_events: {
    label: 'Timeline', singular: 'timeline event',
    fields: [title, {key:'description',label:'Description',type:'area'}, {key:'date',label:'Date',type:'date',required:true}, category, {key:'image_id',label:'Image',type:'image'}, visibility],
    defaults: { title:'',description:'',date:'',category:'Research',image_id:null,visibility:'private' }
  },
  social_links: {
    label: 'Social links', singular: 'social link',
    fields: [{key:'label',label:'Link label',required:true},{key:'url',label:'URL or mailto link',required:true},visibility],
    defaults: { label:'',url:'',visibility:'private' }
  }
}