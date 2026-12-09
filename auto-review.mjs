// Local OCR can only assess a screenshot's appearance, not a real YouTube subscription.
// Automatic approvals are explicitly visual-only and require a visible official handle.
export function decideVisualReview(evidence){
  const e=evidence||{};
  const strong=e.status==='visual_match'&&e.state==='subscribed'&&
    ['exact_handle','ocr_handle_variant'].includes(e.channel_identity)&&Number(e.confidence)>=0.65&&
    Boolean(String(e.button_text||'').trim())&&e.altered_or_ambiguous!==true&&
    e.image_valid===true&&e.youtube_context==='confirmed'&&e.fraud_result==='clear';
  if(strong)return {
    status:'approved',
    reason:'Print visualmente compatível: o OCR identificou o @handle e o botão de inscrição ativa. Isso NÃO comprova inscrição real no YouTube.'
  };
  if(e.fraud_result&&e.fraud_result!=='clear')return {
    status:'rejected',
    reason:e.fraud_reason||'A imagem exige revisão manual de segurança.'
  };
  if(e.status==='not_subscribed')return {
    status:'rejected',
    reason:'O botão da imagem parece indicar que a inscrição ainda não está ativa. Envie outro print mostrando o botão Inscrito.'
  };
  if(e.status==='unavailable')return {
    status:'rejected',
    reason:'Não foi possível analisar a imagem. Envie novamente um print nítido em PNG, JPG ou WebP.'
  };
  return {
    status:'rejected',
    reason:'OCR inconclusivo: não foi possível confirmar os dois elementos. O proprietário pode clicar com o botão direito na imagem > Apps > Verificar print ou usar /verificar com o ID da mensagem/conta.'
  };
}
export function reviewReply(id,review){
  if(review?.status==='approved')return '✅ Pedido #'+id+' analisado automaticamente. O print foi aceito visualmente e seu cargo foi liberado. Confira #download e #gerar-key-free-external. Uma foto não comprova inscrição real.';
  if(review?.status==='superseded')return 'ℹ️ Pedido #'+id+' foi atualizado com outra imagem. O bot analisará a versão mais recente.';
  return '⚠️ Pedido #'+id+' analisado automaticamente, mas não liberado. '+String(review?.reason||'Envie outro print para nova análise.')+' Envie outra foto em #liberar-acesso se preferir.';
}
